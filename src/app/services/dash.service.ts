import { Injectable, inject } from '@angular/core';
import {
  Firestore,
  collection,
  where,
  query,
  getCountFromServer,
  addDoc,
  serverTimestamp,
  collectionData,
  orderBy,
  doc,
  updateDoc,
  deleteDoc
} from '@angular/fire/firestore';
import { Observable } from 'rxjs';

export interface TipoEleicaoStats {
  total: number;
  agendada: number;
  emAndamento: number;
  finalizada: number;
  desconhecido: number;
}

export interface EleicaoStats {
  total: number;
  agendada: number;
  emAndamento: number;
  finalizada: number;
  desconhecido: number;
  detalhes?: {
    diretoria: TipoEleicaoStats;
    oficiais: TipoEleicaoStats;
    pastores: TipoEleicaoStats;
  };
}

export interface ContactMessage {
  id?: string;
  name: string;
  email: string;
  phone: string;
  message: string;
  read?: boolean;
  createdAt?: any;
}

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private db = inject(Firestore);

  private eleicoesColRef = collection(this.db, 'eleicoes');
  private oficiaisColRef = collection(this.db, 'eleicoes-oficiais');
  private pastoraisColRef = collection(this.db, 'eleicoes-pastorais');
  private mensagensColRef = collection(this.db, 'mensagens_contato');

  async saveMessage(msg: ContactMessage): Promise<void> {
    await addDoc(this.mensagensColRef, {
      ...msg,
      read: false,
      createdAt: serverTimestamp()
    });
  }

  getMessages(): Observable<ContactMessage[]> {
    const q = query(this.mensagensColRef, orderBy('createdAt', 'desc'));
    return collectionData(q, { idField: 'id' }) as Observable<ContactMessage[]>;
  }

  async markAsRead(id: string, read: boolean = true): Promise<void> {
    const docRef = doc(this.db, 'mensagens_contato', id);
    await updateDoc(docRef, { read });
  }

  async deleteMessage(id: string): Promise<void> {
    const docRef = doc(this.db, 'mensagens_contato', id);
    await deleteDoc(docRef);
  }

  private async getStatsForCollection(colRef: any, nome: string): Promise<TipoEleicaoStats> {
    try {
      const [totalSnap, agendadaSnap, emAndamentoSnap, finalizadaSnap] = await Promise.all([
        getCountFromServer(colRef),
        getCountFromServer(query(colRef, where('status', 'in', ['agendada', 'aguardando']))),
        getCountFromServer(query(colRef, where('status', '==', 'em_andamento'))),
        getCountFromServer(query(colRef, where('status', '==', 'finalizada')))
      ]);

      const total = totalSnap.data().count;
      const agendada = agendadaSnap.data().count;
      const emAndamento = emAndamentoSnap.data().count;
      const finalizada = finalizadaSnap.data().count;
      const desconhecido = Math.max(0, total - (agendada + emAndamento + finalizada));

      return { total, agendada, emAndamento, finalizada, desconhecido };
    } catch (err) {
      console.warn(`[DashboardService] Erro com operador 'in' para '${nome}', tentando query direta:`, err);
      try {
        const [totalSnap, agendadaSnap, emAndamentoSnap, finalizadaSnap] = await Promise.all([
          getCountFromServer(colRef),
          getCountFromServer(query(colRef, where('status', '==', 'agendada'))),
          getCountFromServer(query(colRef, where('status', '==', 'em_andamento'))),
          getCountFromServer(query(colRef, where('status', '==', 'finalizada')))
        ]);

        const total = totalSnap.data().count;
        const agendada = agendadaSnap.data().count;
        const emAndamento = emAndamentoSnap.data().count;
        const finalizada = finalizadaSnap.data().count;
        const desconhecido = Math.max(0, total - (agendada + emAndamento + finalizada));

        return { total, agendada, emAndamento, finalizada, desconhecido };
      } catch (fallbackErr) {
        console.error(`[DashboardService] Erro crítico ao buscar estatísticas para '${nome}':`, fallbackErr);
        return { total: 0, agendada: 0, emAndamento: 0, finalizada: 0, desconhecido: 0 };
      }
    }
  }

  async getEstatisticasEleicoes(): Promise<EleicaoStats> {
    try {
      const [diretoria, oficiais, pastores] = await Promise.all([
        this.getStatsForCollection(this.eleicoesColRef, 'Diretoria (eleicoes)'),
        this.getStatsForCollection(this.oficiaisColRef, 'Oficiais (eleicoes-oficiais)'),
        this.getStatsForCollection(this.pastoraisColRef, 'Pastorais (eleicoes-pastorais)')
      ]);

      const total = diretoria.total + oficiais.total + pastores.total;
      const agendada = diretoria.agendada + oficiais.agendada + pastores.agendada;
      const emAndamento = diretoria.emAndamento + oficiais.emAndamento + pastores.emAndamento;
      const finalizada = diretoria.finalizada + oficiais.finalizada + pastores.finalizada;
      const desconhecido = diretoria.desconhecido + oficiais.desconhecido + pastores.desconhecido;

      return {
        total,
        agendada,
        emAndamento,
        finalizada,
        desconhecido,
        detalhes: {
          diretoria,
          oficiais,
          pastores
        }
      };
    } catch (error) {
      console.error('Erro ao buscar estatísticas agregadas de eleições:', error);
      return { total: 0, agendada: 0, emAndamento: 0, finalizada: 0, desconhecido: 0 };
    }
  }
}
