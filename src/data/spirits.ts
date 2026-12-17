/** Spirit beasts the Çağırıcı can call. All original creatures. */
export type SpiritKind = 'stag' | 'hawk' | 'frog' | 'elephant' | 'koi' | 'roc';

export interface SpiritDef {
  id: SpiritKind;
  name: string;
  text: string;
  color: string;
}

export const spirits: SpiritDef[] = [
  { id: 'stag', name: 'Gölge Geyiği', text: 'Yakındaki lanete koşar ve boynuzlar.', color: '#b48cff' },
  { id: 'hawk', name: 'Fırtına Şahini', text: 'Uçar; çok hızlı pike yapıp gagalar.', color: '#7fd4ff' },
  { id: 'frog', name: 'Bataklık Kurbağası', text: 'Diliyle uzaktaki laneti yanına çeker ve sersemletir.', color: '#7dff8a' },
  { id: 'elephant', name: 'Sel Fili', text: 'Uzaktan hortumuyla su püskürtür; laneti geri savurur.', color: '#5a9bff' },
  { id: 'koi', name: 'Ay Sazanı', text: 'Havada yüzer; yanında dolaşıp yaralarını kapatır.', color: '#ffd1f0' },
  { id: 'roc', name: 'Gök Kanadı', text: 'Binek. Yanına iner; E ile binersin. Kanat gücü bitene kadar lanetlerin üstünden uçar.', color: '#ffd76a' },
];

export const getSpirit = (id: SpiritKind): SpiritDef => spirits.find((s) => s.id === id)!;
