import { Component, Input, Output, EventEmitter, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Membro } from '../../../../models/Membro';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-votantes-modal',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './votantes-modal.component.html',
  styleUrls: ['./votantes-modal.component.scss']
})
export class VotantesModalComponent {
  @Input() visible: boolean = false;
  @Input() membrosElegiveis: Membro[] = [];
  @Input() votosRegistrados: string[] = []; // IDs dos eleitores que já votaram
  @Input() tituloCargoOuEscrutinio: string = '';

  @Output() close = new EventEmitter<void>();

  activeTab: 'pendentes' | 'votaram' = 'pendentes';
  searchTerm: string = '';

  @HostListener('document:keydown.escape', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent) {
    if (this.visible) {
      this.onClose();
    }
  }

  get idsVotaramSet(): Set<string> {
    return new Set(this.votosRegistrados || []);
  }

  get membrosPendentes(): Membro[] {
    const setVotaram = this.idsVotaramSet;
    return (this.membrosElegiveis || []).filter(m => !setVotaram.has(m.id));
  }

  get membrosQueVotaram(): Membro[] {
    const setVotaram = this.idsVotaramSet;
    return (this.membrosElegiveis || []).filter(m => setVotaram.has(m.id));
  }

  get totalElegiveis(): number {
    return (this.membrosElegiveis || []).length;
  }

  get totalVotaram(): number {
    return this.membrosQueVotaram.length;
  }

  get totalPendentes(): number {
    return this.membrosPendentes.length;
  }

  get percentualConcluido(): number {
    if (this.totalElegiveis === 0) return 0;
    return Math.round((this.totalVotaram / this.totalElegiveis) * 100);
  }

  get listaFiltrada(): Membro[] {
    const lista = this.activeTab === 'pendentes' ? this.membrosPendentes : this.membrosQueVotaram;
    const term = (this.searchTerm || '').trim().toLowerCase();

    if (!term) {
      return [...lista].sort((a, b) => a.nome.localeCompare(b.nome));
    }

    return lista
      .filter(m => m.nome.toLowerCase().includes(term) || m.id.toLowerCase().includes(term))
      .sort((a, b) => a.nome.localeCompare(b.nome));
  }

  onClose(): void {
    this.close.emit();
  }

  copiarLista(): void {
    const lista = this.listaFiltrada;
    if (lista.length === 0) {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'info',
        title: 'Nenhum votante para copiar',
        showConfirmButton: false,
        timer: 2000
      });
      return;
    }

    const statusTexto = this.activeTab === 'pendentes' ? 'Faltam Votar' : 'Já Votaram';
    const cabecalho = `*Lista de Votantes - ${statusTexto}*\n*Cargo/Escrutínio:* ${this.tituloCargoOuEscrutinio}\n*Total:* ${lista.length}\n-----------------------------------\n`;
    
    const linhas = lista.map((m, index) => `${index + 1}. [ID: ${m.id}] ${m.nome}`).join('\n');
    const conteudo = cabecalho + linhas;

    navigator.clipboard.writeText(conteudo).then(() => {
      Swal.fire({
        toast: true,
        position: 'top-end',
        icon: 'success',
        title: 'Lista copiada para a área de transferência!',
        showConfirmButton: false,
        timer: 2500
      });
    }).catch(err => {
      console.error('Erro ao copiar lista:', err);
      Swal.fire('Erro', 'Não foi possível copiar a lista.', 'error');
    });
  }
}
