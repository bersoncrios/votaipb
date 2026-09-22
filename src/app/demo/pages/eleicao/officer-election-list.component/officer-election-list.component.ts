import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { EleicaoOficialService } from '../../../../services/eleicao-oficial.service';
import { AuthService } from '../../../../services/auth.service';
import { EleicaoOficial } from '../../../../models/EleicaoOficial';
import { of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import Swal from 'sweetalert2';

@Component({
    selector: 'app-officer-election-list',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        MatPaginatorModule,
        MatProgressSpinnerModule,
        MatIconModule
    ],
    templateUrl: './officer-election-list.component.html',
    styleUrls: ['./officer-election-list.component.scss'],
})
export class OfficerElectionListComponent implements OnInit {
    private eleicaoOficialService = inject(EleicaoOficialService);
    private authService = inject(AuthService);

    public isLoading = signal(true);
    public error = signal<string | null>(null);
    public isAdmin = signal(false);
    public currentUid = signal<string | null>(null);

    public pageSize = signal(6);
    public pageIndex = signal(0);

    public allEleicoes = signal<EleicaoOficial[]>([]);

    public paginatedEleicoes = computed(() => {
        const eleicoes = this.allEleicoes();
        const start = this.pageIndex() * this.pageSize();
        const end = start + this.pageSize();
        return eleicoes.slice(start, end);
    });

    async ngOnInit() {
        this.isLoading.set(true);
        const adminUid = this.authService.getCurrentUserUid();
        this.currentUid.set(adminUid);

        const admin = await this.authService.isUserAdmin();
        this.isAdmin.set(admin);

        if (!adminUid && !admin) {
            this.error.set('Não foi possível identificar o usuário. Faça login novamente.');
            this.isLoading.set(false);
            return;
        }

        const eleicoes$ = (admin
            ? this.eleicaoOficialService.getAllEleicoesOficiais()
            : this.eleicaoOficialService.getEleicoesOficiaisDoAdmin(adminUid!)
        ).pipe(
            catchError((err) => {
                console.error('Erro ao carregar eleições de oficiais:', err);
                this.error.set('Erro ao carregar eleições de oficiais.');
                return of([]);
            })
        );

        eleicoes$.subscribe({
            next: (data) => {
                this.allEleicoes.set(data);
                this.isLoading.set(false);
            },
            error: () => {
                this.isLoading.set(false);
            }
        });
    }

    async excluirEleicao(eleicao: EleicaoOficial) {
        if (!this.isAdmin()) {
            Swal.fire('Não permitido', 'Apenas administradores podem excluir eleições.', 'error');
            return;
        }

        const result = await Swal.fire({
            title: 'Excluir Eleição?',
            html: `
                <div style="text-align: left;">
                    <p>Tem certeza que deseja excluir permanentemente a eleição de oficiais:</p>
                    <div style="font-weight: 700; font-size: 1.1rem; color: #0f172a; background: #f1f5f9; padding: 0.6rem; border-radius: 8px; margin: 0.5rem 0;">
                        ${eleicao.titulo}
                    </div>
                    <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 0.75rem; margin-top: 1rem; color: #991b1b; font-size: 0.85rem;">
                        <strong>⚠️ Atenção:</strong> Esta ação é irreversível e excluirá todos os votos e cargos.
                    </div>
                </div>
            `,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Sim, excluir',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#dc2626',
            cancelButtonColor: '#64748b',
            reverseButtons: true
        });

        if (result.isConfirmed) {
            try {
                await this.eleicaoOficialService.deleteEleicaoOficial(eleicao.id);
                await Swal.fire('Excluída!', 'A eleição de oficiais foi excluída com sucesso.', 'success');
                this.allEleicoes.update((list) => list.filter((e) => e.id !== eleicao.id));
            } catch (err: any) {
                console.error('Erro ao excluir eleição de oficiais:', err);
                Swal.fire('Erro', err?.message || 'Falha ao excluir a eleição.', 'error');
            }
        }
    }

    onPageChange(event: PageEvent) {
        this.pageIndex.set(event.pageIndex);
        this.pageSize.set(event.pageSize);
    }
}
