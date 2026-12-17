import { heroes } from '../../data/heroes';
import { quests } from '../../data/quests';
import { Portrait } from '../portraits/Portrait';

interface TitleScreenProps {
  /** 'title' before the first hunt, 'complete' after the last one. */
  variant: 'title' | 'complete';
  onBegin: () => void;
}

export function TitleScreen({ variant, onBegin }: TitleScreenProps) {
  const complete = variant === 'complete';
  return (
    <div className="arena-bg flex h-full flex-col items-center justify-center gap-6 px-6 text-center" data-testid={`${variant}-screen`}>
      <div>
        <p className="text-xs uppercase tracking-[0.5em] text-mist">{complete ? 'Vadi artık sessiz' : 'Açık dünyada bir lanet avı'}</p>
        <h1 className="mt-2 font-display text-6xl font-black uppercase tracking-[0.25em] text-white">Seal Hunters</h1>
      </div>

      <div className="flex flex-wrap justify-center gap-3">
        {heroes.map((h) => (
          <div key={h.id} className="w-24">
            <Portrait id={h.id} accent={h.accent} className="h-24 w-24" />
            <p className="mt-1 font-display text-sm font-bold tracking-wide">{h.name}</p>
          </div>
        ))}
      </div>

      <p className="max-w-md text-sm leading-6 text-mist">
        {complete
          ? `${quests.length} büyük lanetin hepsi mühürlendi. Vadinin altında daha eski bir şey hâlâ uyuyor; ama o av başka bir gecenin işi.`
          : 'Terk edilmiş vadiyi yürüyerek keşfet. Kapanlardan çıkan lanetleri yumruğun, kılıcın ve öz enerjinle yen; her görevi bitirip büyük lanetin saklandığı yeri ortaya çıkar ve onu kendi ellerinle mühürle.'}
      </p>

      <button
        type="button"
        onClick={onBegin}
        className="rounded-lg bg-white px-8 py-3 font-display text-xl font-bold uppercase tracking-widest text-ink-950 transition hover:bg-amber-200"
        data-testid="begin"
      >
        {complete ? 'Yeniden avlan' : 'Avcını seç'}
      </button>

      {!complete && (
        <p className="text-[11px] uppercase tracking-widest text-mist">
          Fare: bakış ve saldırı · WASD: yürü · Tab: yumruk/kılıç · Q: ruha hareket yaptır · G: alan açılımı · T: yetenek sayfası
        </p>
      )}
    </div>
  );
}
