import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { EleicaoAdminService } from '../../../../services/eleicao-admin.service';
import { EleicaoOficialService } from '../../../../services/eleicao-oficial.service';
import { EleicaoPastoralService } from '../../../../services/eleicao-pastoral.service';
import { AuthService } from '../../../../services/auth.service';
import { combineLatest, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatTooltipModule } from '@angular/material/tooltip';
import Swal from 'sweetalert2';

export interface UnifiedEleicao {
  id: string;
  titulo: string;
  status: 'agendada' | 'em_andamento' | 'finalizada';
  cargosCount: number;
  membrosCount: number;
  isOficial: boolean;
  isPastoral: boolean;
  tipoRotulo: 'Diretoria' | 'Oficiais' | 'Pastores';
  adminUid: string;
  manageRoute: string[];
  editRoute: string[];
}

@Component({
  selector: 'app-eleicao-list',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatPaginatorModule,
    MatProgressSpinnerModule,
    MatIconModule,
    MatTooltipModule
  ],
  templateUrl: './election-list.component.html',
  styleUrls: ['./election-list.component.scss'],
})
export class EleicaoListComponent implements OnInit {
  private eleicaoAdminService = inject(EleicaoAdminService);
  private eleicaoOficialService = inject(EleicaoOficialService);
  private eleicaoPastoralService = inject(EleicaoPastoralService);
  private authService = inject(AuthService);

  public isLoading = signal(true);
  public error = signal<string | null>(null);

  public isAdmin = signal(false);
  public currentUid = signal<string | null>(null);
  public filtroVisao = signal<'todas' | 'minhas'>('todas');

  public pageSize = signal(6);
  public pageIndex = signal(0);

  public allEleicoes = signal<UnifiedEleicao[]>([]);

  public filteredEleicoes = computed(() => {
    const list = this.allEleicoes();
    if (this.isAdmin() && this.filtroVisao() === 'minhas') {
      const uid = this.currentUid();
      return list.filter((e) => e.adminUid === uid);
    }
    return list;
  });

  public paginatedEleicoes = computed(() => {
    const eleicoes = this.filteredEleicoes();
    const start = this.pageIndex() * this.pageSize();
    const end = start + this.pageSize();
    return eleicoes.slice(start, end);
  });

  async ngOnInit() {
    this.isLoading.set(true);
    const uid = this.authService.getCurrentUserUid();
    this.currentUid.set(uid);

    const admin = await this.authService.isUserAdmin();
    this.isAdmin.set(admin);

    if (!uid && !admin) {
      this.error.set('Não foi possível identificar o usuário. Faça login novamente.');
      this.isLoading.set(false);
      return;
    }

    this.carregarEleicoes();
  }

  carregarEleicoes() {
    this.isLoading.set(true);
    this.error.set(null);

    const uid = this.currentUid();
    const isAdmin = this.isAdmin();

    const diretoria$ = (isAdmin
      ? this.eleicaoAdminService.getAllEleicoes()
      : this.eleicaoAdminService.getEleicoesDoAdmin(uid!)
    ).pipe(
      map((list) =>
        list.map((e) => ({
          id: e.id,
          titulo: e.titulo,
          status: e.status,
          cargosCount: e.cargos ? e.cargos.length : 0,
          membrosCount: e.membrosElegiveis ? e.membrosElegiveis.length : 0,
          isOficial: false,
          isPastoral: false,
          tipoRotulo: 'Diretoria' as const,
          adminUid: e.adminUid,
          manageRoute: ['/eleicoes/gerenciar', e.id],
          editRoute: ['/eleicoes/editar', e.id]
        }))
      ),
      catchError((err) => {
        console.error('Erro ao carregar eleições de diretoria:', err);
        return of([]);
      })
    );

    const oficiais$ = (isAdmin
      ? this.eleicaoOficialService.getAllEleicoesOficiais()
      : this.eleicaoOficialService.getEleicoesOficiaisDoAdmin(uid!)
    ).pipe(
      map((list) =>
        list.map((e) => ({
          id: e.id,
          titulo: e.titulo,
          status: e.status,
          cargosCount: e.cargos ? e.cargos.length : 0,
          membrosCount: e.membrosElegiveis ? e.membrosElegiveis.length : 0,
          isOficial: true,
          isPastoral: false,
          tipoRotulo: 'Oficiais' as const,
          adminUid: e.adminUid,
          manageRoute: ['/eleicoes/oficiais/gerenciar', e.id],
          editRoute: ['/eleicoes/oficiais/editar', e.id]
        }))
      ),
      catchError((err) => {
        console.error('Erro ao carregar eleições de oficiais:', err);
        return of([]);
      })
    );

    const pastorais$ = (isAdmin
      ? this.eleicaoPastoralService.getAllEleicoesPastorais()
      : this.eleicaoPastoralService.getEleicoesPastoraisDoAdmin(uid!)
    ).pipe(
      map((list) =>
        list.map((e) => ({
          id: e.id,
          titulo: e.titulo,
          status: e.status,
          cargosCount: e.cargos ? e.cargos.length : 0,
          membrosCount: e.membrosElegiveis ? e.membrosElegiveis.length : 0,
          isOficial: false,
          isPastoral: true,
          tipoRotulo: 'Pastores' as const,
          adminUid: e.adminUid,
          manageRoute: ['/eleicoes/pastores/gerenciar', e.id],
          editRoute: ['/eleicoes/pastores/editar', e.id]
        }))
      ),
      catchError((err) => {
        console.error('Erro ao carregar eleições pastorais:', err);
        return of([]);
      })
    );

    combineLatest([diretoria$, oficiais$, pastorais$])
      .pipe(map(([d, o, p]) => [...d, ...o, ...p]))
      .subscribe({
        next: (todas) => {
          this.allEleicoes.set(todas);
          this.isLoading.set(false);
        },
        error: (err) => {
          console.error('Erro ao consolidar lista unificada de eleições:', err);
          this.error.set('Erro ao carregar lista de eleições.');
          this.isLoading.set(false);
        }
      });
  }

  async excluirEleicao(eleicao: UnifiedEleicao) {
    if (!this.isAdmin()) {
      Swal.fire('Não permitido', 'Apenas administradores podem excluir eleições.', 'error');
      return;
    }

    const result = await Swal.fire({
      title: 'Excluir Eleição?',
      html: `
        <div style="text-align: left; padding: 0.25rem 0;">
          <p style="margin-bottom: 0.5rem; color: #334155;">Tem certeza que deseja excluir permanentemente a eleição:</p>
          <div style="font-weight: 700; font-size: 1.15rem; color: #0f172a; background: #f1f5f9; padding: 0.6rem 0.8rem; border-radius: 8px; margin: 0.5rem 0; word-break: break-word;">
            ${eleicao.titulo}
          </div>
          <p style="margin: 0.4rem 0; font-size: 0.85rem; color: #64748b;">
            Tipo: <strong>${eleicao.tipoRotulo}</strong> | Status: <strong>${eleicao.status}</strong>
          </p>
          <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 0.75rem; margin-top: 1rem; color: #991b1b; font-size: 0.85rem; line-height: 1.45;">
            <strong>⚠️ Atenção:</strong> Esta ação é irreversível. Todos os cargos, votos registrados e histórico apurado desta eleição serão permanentemente excluídos do banco de dados.
          </div>
        </div>
      `,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sim, excluir eleição',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626',
      cancelButtonColor: '#64748b',
      reverseButtons: true,
      focusCancel: true
    });

    if (result.isConfirmed) {
      try {
        Swal.fire({
          title: 'Excluindo...',
          text: 'Por favor, aguarde.',
          allowOutsideClick: false,
          didOpen: () => {
            Swal.showLoading();
          }
        });

        if (eleicao.isPastoral) {
          await this.eleicaoPastoralService.deleteEleicaoPastoral(eleicao.id);
        } else if (eleicao.isOficial) {
          await this.eleicaoOficialService.deleteEleicaoOficial(eleicao.id);
        } else {
          await this.eleicaoAdminService.deleteEleicao(eleicao.id);
        }

        await Swal.fire({
          title: 'Eleição Excluída!',
          text: `A eleição "${eleicao.titulo}" foi removida com sucesso.`,
          icon: 'success',
          confirmButtonColor: '#16a34a'
        });

        // Remove imediatamente da lista local
        this.allEleicoes.update((list) => list.filter((e) => e.id !== eleicao.id));
      } catch (err: any) {
        console.error('Erro ao excluir eleição:', err);
        Swal.fire({
          title: 'Erro ao excluir',
          text: err?.message || 'Ocorreu um erro ao tentar excluir a eleição.',
          icon: 'error',
          confirmButtonColor: '#dc2626'
        });
      }
    }
  }

  onPageChange(event: PageEvent) {
    this.pageIndex.set(event.pageIndex);
    this.pageSize.set(event.pageSize);
  }
}
