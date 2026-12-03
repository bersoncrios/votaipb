import { Component, OnInit, inject, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, RouterModule } from '@angular/router';

import { EleicaoOficialService } from '../../../../services/eleicao-oficial.service';
import { EleicaoOficial } from '../../../../models/EleicaoOficial';
import { CargoOficial } from '../../../../models/CargoOficial';
import { Observable, of } from 'rxjs';
import { switchMap, catchError } from 'rxjs/operators';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import Swal from 'sweetalert2';
import { VotantesModalComponent } from '../votantes-modal.component/votantes-modal.component';
import { Membro } from '../../../../models/Membro';

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';

@Component({
    selector: 'app-manage-officer-election',
    standalone: true,
    imports: [
        CommonModule,
        RouterModule,
        MatButtonModule,
        MatIconModule,
        MatProgressSpinnerModule,
        VotantesModalComponent
    ],
    templateUrl: './manage-officer-election.component.html',
    styleUrls: ['./manage-officer-election.component.scss']
})
export class ManageOfficerElectionComponent implements OnInit {

    @ViewChild('qrCanvas') qrCanvasRef!: ElementRef<HTMLCanvasElement>;

    private route = inject(ActivatedRoute);
    private eleicaoService = inject(EleicaoOficialService);

    eleicaoId: string | null = null;
    eleicao$: Observable<EleicaoOficial | null> = of(null);

    // Controle de sanfona de resultados
    private resultadosExpandidosSet = new Set<string>();

    // Modal Votantes
    modalVotantesVisivel: boolean = false;
    modalMembrosElegiveis: Membro[] = [];
    modalVotosRegistrados: string[] = [];
    modalTituloCargoOuEscrutinio: string = '';

    // Modal QR Code
    modalQrCodeVisivel: boolean = false;
    qrCodeLink: string = '';
    qrCodeTituloEleicao: string = '';

    abrirModalVotantes(eleicao: EleicaoOficial, cargo: CargoOficial): void {
        this.modalMembrosElegiveis = eleicao.membrosElegiveis || [];
        this.modalVotosRegistrados = (cargo.votos || []).map(v => v.eleitorId);
        this.modalTituloCargoOuEscrutinio = cargo.titulo;
        this.modalVotantesVisivel = true;
    }

    fecharModalVotantes(): void {
        this.modalVotantesVisivel = false;
    }

    ngOnInit() {
        this.eleicao$ = this.route.paramMap.pipe(
            switchMap(params => {
                this.eleicaoId = params.get('id');
                if (this.eleicaoId) {
                    return this.eleicaoService.getEleicaoOficial(this.eleicaoId);
                }
                return of(null);
            }),
            catchError(err => {
                console.error('Erro ao carregar eleição:', err);
                return of(null);
            })
        );
    }

    formatStatus(status: string | undefined): string {
        if (!status) return '';
        const mapStatus: Record<string, string> = {
            'em_andamento': 'Em Andamento',
            'em_votacao': 'Em Votação',
            'EM_VOTACAO': 'Em Votação',
            'agendada': 'Agendada',
            'finalizada': 'Finalizada',
            'finalizado': 'Finalizada',
            'aguardando': 'Aguardando Início'
        };
        return mapStatus[status] || mapStatus[status.toLowerCase()] || status;
    }

    getCargoTitulo(eleicao: EleicaoOficial, cargoId: string): string {
        const cargo = eleicao.cargos?.find(c => c.id === cargoId);
        return cargo ? cargo.titulo : 'Cargo em Votação';
    }


    async onAbrirVotacao(eleicao: EleicaoOficial, cargo: CargoOficial) {
        if (eleicao.cargoAbertoId) {
            Swal.fire('Atenção', 'Já existe uma votação aberta. Feche-a antes de abrir outra.', 'warning');
            return;
        }

        try {
            await this.eleicaoService.abrirVotacao(eleicao.id, cargo.id);
            Swal.fire('Sucesso', `Votação para ${cargo.titulo} iniciada!`, 'success');
        } catch (e: any) {
            Swal.fire('Erro', `Erro ao abrir votação: ${e.message}`, 'error');
        }
    }

    getMinimoVotosNecessarios(totalElegiveis: number): number {
        if (totalElegiveis <= 0) return 0;
        return Math.floor(totalElegiveis / 2) + 1;
    }

    async onEncerrarVotacao(eleicao: EleicaoOficial, cargo: CargoOficial) {
        const totalElegiveis = eleicao.membrosElegiveis?.length || 0;
        const votosComputados = cargo.votos?.length || 0;
        const minimoNecessario = this.getMinimoVotosNecessarios(totalElegiveis);

        if (votosComputados < minimoNecessario) {
            Swal.fire({
                title: 'Quórum Insuficiente',
                html: `Para encerrar a votação, é necessário atingir o quórum de <b>50% + 1 voto</b>.<br><br>` +
                      `• Votos computados: <b>${votosComputados}</b> / <b>${totalElegiveis}</b><br>` +
                      `• Mínimo necessário: <b>${minimoNecessario} votos</b><br>` +
                      `• Faltam: <b>${minimoNecessario - votosComputados} voto(s)</b> para atingir a maioria.`,
                icon: 'warning',
                confirmButtonText: 'Entendido'
            });
            return;
        }

        const { value: confirmou } = await Swal.fire({
            title: 'Confirmar Encerramento',
            text: 'Deseja encerrar a votação e apurar os votos?',
            icon: 'question',
            showCancelButton: true,
            confirmButtonText: 'Sim, encerrar',
            cancelButtonText: 'Cancelar'
        });

        if (!confirmou) return;

        try {
            await this.eleicaoService.fecharVotacao(eleicao.id, cargo.id);
            Swal.fire('Sucesso', `Votação para ${cargo.titulo} encerrada e apurada!`, 'success');
        } catch (e: any) {
            Swal.fire('Erro', `Erro ao encerrar votação: ${e.message}`, 'error');
        }
    }

    async onCopiarLink(eleicaoId: string) {
        const origin = window.location.origin;
        const link = `${origin}/votar-oficial/${eleicaoId}`;
        try {
            await navigator.clipboard.writeText(link);
            Swal.fire('Link Copiado!', link, 'success');
        } catch (err) {
            Swal.fire('Erro', 'Não foi possível copiar o link.', 'error');
        }
    }

    abrirModalQrCode(eleicao: EleicaoOficial): void {
        const origin = window.location.origin;
        this.qrCodeLink = `${origin}/votar-oficial/${eleicao.id}`;
        this.qrCodeTituloEleicao = eleicao.titulo;
        this.modalQrCodeVisivel = true;
        // Aguarda o DOM renderizar o canvas antes de gerar o QR
        setTimeout(() => this.gerarQrCode(), 100);
    }

    fecharModalQrCode(): void {
        this.modalQrCodeVisivel = false;
    }

    async copiarQrLink(): Promise<void> {
        try {
            await navigator.clipboard.writeText(this.qrCodeLink);
            Swal.fire('Link Copiado!', this.qrCodeLink, 'success');
        } catch (err) {
            Swal.fire('Erro', 'Não foi possível copiar o link.', 'error');
        }
    }

    private async gerarQrCode(): Promise<void> {
        if (!this.qrCanvasRef?.nativeElement) return;
        try {
            await QRCode.toCanvas(this.qrCanvasRef.nativeElement, this.qrCodeLink, {
                width: 280,
                margin: 2,
                color: {
                    dark: '#0f172a',
                    light: '#ffffff'
                }
            });
        } catch (err) {
            console.error('Erro ao gerar QR Code:', err);
        }
    }

    baixarQrCode(): void {
        const canvas = this.qrCanvasRef?.nativeElement;
        if (!canvas) return;
        const link = document.createElement('a');
        const safeTitle = this.qrCodeTituloEleicao.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        link.download = `qrcode_${safeTitle}.png`;
        link.href = canvas.toDataURL('image/png');
        link.click();
    }

    getVotosBrancos(cargo: CargoOficial): number {
        if (!cargo || !cargo.votos) return 0;
        return cargo.votos.filter(v => v.candidatosIds && v.candidatosIds.includes('BRANCO')).length;
    }

    getVotosNulos(cargo: CargoOficial): number {
        if (!cargo || !cargo.votos) return 0;
        return cargo.votos.filter(v => v.candidatosIds && v.candidatosIds.includes('NULO')).length;
    }

    getMinimoVotosParaSerEleito(cargo: CargoOficial): number {
        const totalVotantes = cargo.votos?.length || 0;
        return totalVotantes > 0 ? Math.floor(totalVotantes / 2) + 1 : 1;
    }

    isCandidatoEleito(cargo: CargoOficial, resultado: { votos: number }, index: number): boolean {
        if (index >= cargo.vagas) return false;
        const minimoNecessario = this.getMinimoVotosParaSerEleito(cargo);
        return resultado.votos >= minimoNecessario && resultado.votos > 0;
    }

    getResultadosOrdenados(cargo: CargoOficial): { nome: string; votos: number }[] {

        // Conta votos para cada candidato
        const contagemVotos = new Map<string, number>();

        cargo.candidatos.forEach(c => contagemVotos.set(c.userId, 0));

        cargo.votos.forEach(voto => {
            voto.candidatosIds.forEach(candidatoId => {
                if (contagemVotos.has(candidatoId)) {
                    contagemVotos.set(candidatoId, (contagemVotos.get(candidatoId) || 0) + 1);
                }
            });
        });

        // Cria array com nome e votos
        const resultados = cargo.candidatos.map(candidato => ({
            nome: candidato.nome,
            votos: contagemVotos.get(candidato.userId) || 0
        }));

        // Ordena por votos (decrescente)
        return resultados.sort((a, b) => b.votos - a.votos);
    }

    toggleResultados(cargoId: string): void {
        if (this.resultadosExpandidosSet.has(cargoId)) {
            this.resultadosExpandidosSet.delete(cargoId);
        } else {
            this.resultadosExpandidosSet.add(cargoId);
        }
    }

    isResultadosExpandidos(cargoId: string): boolean {
        return this.resultadosExpandidosSet.has(cargoId);
    }

    async onGerarPdfGeral(eleicao: EleicaoOficial) {
        const escolha = await Swal.fire({
            title: 'Como deseja o relatório?',
            text: 'Escolha quais candidatos devem aparecer no PDF.',
            icon: 'question',
            showDenyButton: true,
            showCancelButton: true,
            confirmButtonText: 'PDF completo',
            denyButtonText: 'Somente com votos',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#102a4c',
            denyButtonColor: '#2f8f5b'
        });

        if (!escolha.isConfirmed && !escolha.isDenied) return;
        const somenteComVotos = escolha.isDenied;

        const doc = new jsPDF();
        const PAGE_WIDTH = doc.internal.pageSize.width;
        const PAGE_HEIGHT = doc.internal.pageSize.height;
        const MARGEM = 14;
        let cursorY = 20;

        const primaryColor = [16, 42, 76] as [number, number, number];
        const accentColor = [47, 143, 91] as [number, number, number];
        const secondaryColor = [101, 116, 139] as [number, number, number];
        const successColor = accentColor;

        // --- CABEÇALHO (Primeira Página) ---
        doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.rect(0, 0, PAGE_WIDTH, 40, 'F');
        doc.setFillColor(accentColor[0], accentColor[1], accentColor[2]);
        doc.rect(0, 38, PAGE_WIDTH, 2, 'F');
        
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(22);
        doc.text('Relatório Oficial de Eleição', MARGEM, 20);
        
        doc.setFontSize(12);
        doc.setFont('helvetica', 'normal');
        doc.text('Sistema VotaIPB - Plataforma de Votação', MARGEM, 28);
        
        doc.setTextColor(0, 0, 0);
        cursorY = 55;
        
        // Caixa de informações da Eleição
        doc.setDrawColor(220, 220, 220);
        doc.setFillColor(248, 250, 252);
        doc.roundedRect(MARGEM, cursorY, PAGE_WIDTH - (MARGEM * 2), 25, 3, 3, 'FD');
        
        doc.setFontSize(14);
        doc.setFont('helvetica', 'bold');
        doc.text(`Eleição: ${eleicao.titulo}`, MARGEM + 5, cursorY + 10);
        
        doc.setFontSize(11);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(primaryColor[0], primaryColor[1], primaryColor[2]);
        doc.text(`Status: ${this.formatStatus(eleicao.status)}`, MARGEM + 5, cursorY + 18);
        doc.setTextColor(0, 0, 0);
        
        cursorY += 35;
        // --- FIM CABEÇALHO ---

        for (const cargo of eleicao.cargos) {
            if (cursorY > PAGE_HEIGHT - 60) {
                doc.addPage();
                cursorY = 20;
            }

            // Cabeçalho do Cargo
            cursorY += 10;
            doc.setFillColor(237, 245, 252);
            doc.roundedRect(MARGEM, cursorY, PAGE_WIDTH - (MARGEM * 2), 16, 2, 2, 'F');
            doc.setFillColor(primaryColor[0], primaryColor[1], primaryColor[2]);
            doc.rect(MARGEM, cursorY, 4, 16, 'F');
            
            doc.setFontSize(16);
            doc.setFont('helvetica', 'bold');
            doc.text(cargo.titulo, MARGEM + 9, cursorY + 10.5);
            cursorY += 22;

            doc.setFontSize(11);
            doc.setFont('helvetica', 'normal');
            doc.setTextColor(secondaryColor[0], secondaryColor[1], secondaryColor[2]);
            doc.text(`Status do Cargo: ${this.formatStatus(cargo.status)}`, MARGEM, cursorY);
            cursorY += 8;

            const resultados = this.getResultadosOrdenados(cargo);
            const resultadosVisiveis = somenteComVotos ? resultados.filter(item => item.votos > 0) : resultados;
            const totalVotos = cargo.votos?.length || 0;
            
            let tableBody: any[] = [];
            let totalValidos = 0;
            
            if (cargo.status === 'finalizado') {
                totalValidos = resultados.reduce((acc, curr) => acc + curr.votos, 0);
                tableBody = resultadosVisiveis.map((item, index) => {
                    const pct = totalValidos > 0 ? ((item.votos / totalValidos) * 100).toFixed(1) + '%' : '0%';
                    const eleito = this.isCandidatoEleito(cargo, item, index) ? 'SIM' : 'NÃO';
                    return [
                        `${index + 1}º`,
                        item.nome,
                        item.votos.toString(),
                        pct,
                        eleito
                    ];
                });

                tableBody.push(['', '', '', '', '']); // empty separator
                
                const brancos = this.getVotosBrancos(cargo);
                const nulos = this.getVotosNulos(cargo);

                const brancosPct = totalVotos > 0 ? ((brancos / totalVotos) * 100).toFixed(1) + '%' : '0%';
                tableBody.push(['-', 'Votos em Branco', brancos.toString(), brancosPct, '-']);
                
                const nulosPct = totalVotos > 0 ? ((nulos / totalVotos) * 100).toFixed(1) + '%' : '0%';
                tableBody.push(['-', 'Votos Nulos', nulos.toString(), nulosPct, '-']);

                tableBody.push(['', 'Total de Votos Registrados', totalVotos.toString(), '', '']);
            }

            if (cargo.status !== 'finalizado') {
                doc.setFontSize(11);
                doc.setFont('helvetica', 'italic');
                doc.setTextColor(150, 150, 150);
                doc.text('Eleição para este cargo ainda não foi finalizada.', MARGEM, cursorY);
                doc.setTextColor(0, 0, 0);
                cursorY += 15;
            } else {
                const tableHead = [['Pos.', 'Candidato', 'Votos', '% Válidos', 'Eleito']];

                autoTable(doc, {
                    head: tableHead,
                    body: tableBody,
                    startY: cursorY,
                    theme: 'striped',
                    headStyles: { 
                        fillColor: primaryColor,
                        textColor: 255, 
                        fontStyle: 'bold',
                        cellPadding: 4
                    },
                    bodyStyles: { textColor: [31, 48, 70], cellPadding: 3.5 },
                    alternateRowStyles: { fillColor: [248, 250, 252] },
                    styles: { lineColor: [224, 233, 242], lineWidth: 0.2 },
                    columnStyles: {
                        0: { cellWidth: 20, halign: 'center' },
                        2: { cellWidth: 30, halign: 'center' },
                        3: { cellWidth: 30, halign: 'center' },
                        4: { cellWidth: 25, halign: 'center' }
                    },
                    willDrawCell: (data) => {
                        if (data.row.index >= resultadosVisiveis.length) {
                            doc.setFont('helvetica', 'bold');
                            if (data.row.index === resultadosVisiveis.length) {
                                doc.setFillColor(255, 255, 255); // separador
                            } else {
                                doc.setFillColor(240, 240, 240); // sumario bg
                            }
                        } else if (data.column.index === 4) {
                            if (data.cell.text[0] === 'SIM') {
                                doc.setTextColor(16, 185, 129); // green
                                doc.setFont('helvetica', 'bold');
                            }
                        }
                    }
                });

                cursorY = (doc as any).lastAutoTable.finalY + 15;
            }
            
            // Separador entre cargos
            if (cursorY < PAGE_HEIGHT - 30) {
                doc.setDrawColor(200, 200, 200);
                doc.setLineWidth(0.5);
                doc.line(MARGEM, cursorY, PAGE_WIDTH - MARGEM, cursorY);
                cursorY += 10;
            }
        }

        this.adicionarRodapeGeral(doc, MARGEM, PAGE_WIDTH, PAGE_HEIGHT);

        const safeFileName = eleicao.titulo.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        doc.save(`relatorio_oficiais_${safeFileName}.pdf`);
    }

    private adicionarRodapeGeral(doc: jsPDF, margemEsquerda: number, pageWidth: number, pageHeight: number): void {
        const pageCount = (doc as any).internal.getNumberOfPages();
        for (let i = 1; i <= pageCount; i++) {
            doc.setPage(i);
            doc.setFontSize(9);
            doc.setTextColor(120);
            doc.setDrawColor(220, 220, 220);
            doc.setLineWidth(0.5);
            doc.line(margemEsquerda, pageHeight - 15, pageWidth - margemEsquerda, pageHeight - 15);
            const textLeft = `Documento gerado pelo sistema VotaIPB em ${new Date().toLocaleString('pt-BR')}`;
            const textRight = `Página ${i} de ${pageCount}`;
            doc.text(textLeft, margemEsquerda, pageHeight - 8);
            const textWidth = doc.getTextWidth(textRight);
            doc.text(textRight, pageWidth - margemEsquerda - textWidth, pageHeight - 8);
        }
    }
}
