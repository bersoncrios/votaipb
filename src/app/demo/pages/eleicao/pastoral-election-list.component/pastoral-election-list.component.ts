import { Component, OnInit, inject, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { EleicaoPastoralService } from '../../../../services/eleicao-pastoral.service';
import { EleicaoPastoral } from '../../../../models/EleicaoPastoral';
import { AuthService } from '../../../../services/auth.service';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import Swal from 'sweetalert2';

@Component({
    selector: 'app-pastoral-election-list',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        MatProgressSpinnerModule,
        MatIconModule,
        MatPaginatorModule
    ],
    templateUrl: './pastoral-election-list.component.html',
    styleUrls: ['./pastoral-election-list.component.scss']
})
export class PastoralElectionListComponent implements OnInit {
    private eleicaoService = inject(EleicaoPastoralService);
    private authService = inject(AuthService);

    public allEleicoes = signal<EleicaoPastoral[]>([]);
    public isLoading = signal<boolean>(true);
    public error = signal<string | null>(null);
    public isAdmin = signal<boolean>(false);
    public currentUid = signal<string | null>(null);

    public pageIndex = signal<number>(0);
    public pageSize = signal<number>(6);

    public paginatedEleicoes = computed(() => {
        const startIndex = this.pageIndex() * this.pageSize();
        return this.allEleicoes().slice(startIndex, startIndex + this.pageSize());
    });

    async ngOnInit(): Promise<void> {
        this.isLoading.set(true);
        const adminUid = this.authService.getCurrentUserUid();
        this.currentUid.set(adminUid);

        const admin = await this.authService.isUserAdmin();
        this.isAdmin.set(admin);

        if (!adminUid && !admin) {
            this.error.set('Usuário não autenticado.');
            this.isLoading.set(false);
            return;
        }

        const request$ = admin
            ? this.eleicaoService.getAllEleicoesPastorais()
            : this.eleicaoService.getEleicoesPastoraisDoAdmin(adminUid!);

        request$.subscribe({
            next: (data) => {
                this.allEleicoes.set(data);
                this.isLoading.set(false);
            },
            error: (err) => {
                console.error('Erro ao carregar eleições pastorais:', err);
                this.error.set('Erro ao carregar a lista de eleições pastorais.');
                this.isLoading.set(false);
            }
        });
    }

    async excluirEleicao(eleicao: EleicaoPastoral) {
        if (!this.isAdmin()) {
            Swal.fire('Não permitido', 'Apenas administradores podem excluir eleições.', 'error');
            return;
        }

        const result = await Swal.fire({
            title: 'Excluir Eleição Pastoral?',
            html: `
                <div style="text-align: left;">
                    <p>Tem certeza que deseja excluir permanentemente a eleição pastoral:</p>
                    <div style="font-weight: 700; font-size: 1.1rem; color: #0f172a; background: #f1f5f9; padding: 0.6rem; border-radius: 8px; margin: 0.5rem 0;">
                        ${eleicao.titulo}
                    </div>
                    <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 8px; padding: 0.75rem; margin-top: 1rem; color: #991b1b; font-size: 0.85rem;">
                        <strong>⚠️ Atenção:</strong> Esta ação é irreversível e excluirá todos os votos pastorais e cargos.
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
                await this.eleicaoService.deleteEleicaoPastoral(eleicao.id);
                await Swal.fire('Excluída!', 'A eleição pastoral foi excluída com sucesso.', 'success');
                this.allEleicoes.update((list) => list.filter((e) => e.id !== eleicao.id));
            } catch (err: any) {
                console.error('Erro ao excluir eleição pastoral:', err);
                Swal.fire('Erro', err?.message || 'Falha ao excluir a eleição pastoral.', 'error');
            }
        }
    }

    onPageChange(event: PageEvent): void {
        this.pageIndex.set(event.pageIndex);
        this.pageSize.set(event.pageSize);
    }
}
