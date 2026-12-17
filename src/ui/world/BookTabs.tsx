import { book, chapters } from '../../data/book';
import { bosses } from '../../data/bosses';
import { jobs } from '../../data/npcs';
import { quests } from '../../data/quests';
import { realms } from '../../data/realms';
import { jobKills, memberName, TEAM_MAX, useGameStore } from '../../store/gameStore';
import { FOES } from '../../world/combat';

/** Kitap: every blight met so far, how often it fell, how it fights and what it leaves; then the story. */
export function BookTab() {
  const kills = useGameStore((s) => s.progress.kills);
  const stage = useGameStore((s) => s.stage);
  const total = Object.values(kills).reduce((a, b) => a + b, 0);
  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-[2fr_1fr]" data-testid="book">
      <div>
        <p className="mb-3 text-sm text-mist">
          Yendiğin lanetler buraya yazılır. Toplam: <span className="font-semibold text-amber-300">{total}</span>. Henüz yenmediklerinin sayfası kapalıdır.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {book.map((entry) => {
            const count = kills[entry.kind] ?? 0;
            const known = count > 0;
            return (
              <div key={entry.kind} className={`rounded-xl p-3 ring-1 ${known ? 'bg-white/5 ring-white/15' : 'bg-black/30 ring-white/5'}`} data-testid={`book-${entry.kind}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <h4 className="font-display text-lg font-bold">{known ? entry.name : '???'}</h4>
                  <span className="shrink-0 text-xs text-mist">
                    {known ? `Rütbe ${FOES[entry.kind].rank} · ` : ''}
                    <span className={known ? 'font-semibold text-amber-300' : ''}>{count} kez</span>
                  </span>
                </div>
                {known ? (
                  <>
                    <p className="mt-1 text-sm text-white/80">{entry.text}</p>
                    <ul className="mt-2 list-disc pl-5 text-xs text-rose-200">
                      {entry.attacks.map((a) => (
                        <li key={a}>{a}</li>
                      ))}
                    </ul>
                    <p className="mt-2 text-xs text-emerald-200">Bırakır: {entry.drops}</p>
                  </>
                ) : (
                  <p className="mt-1 text-sm text-mist">Bu laneti bir kez yen; sayfası açılır.</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div>
        <h3 className="font-display text-xl font-bold tracking-wide">Hikâye</h3>
        <p className="text-xs text-mist">
          Şu an: {realms[(quests[stage] ?? quests[quests.length - 1]!).realm].name} · Bölüm {Math.min(stage + 1, quests.length)}/{quests.length}
        </p>
        {chapters.slice(0, stage + 1).map((c) => (
          <div key={c.title} className="mt-3 rounded-xl bg-white/5 p-3 ring-1 ring-white/10">
            <h4 className="font-display font-bold text-amber-200">{c.title}</h4>
            <p className="mt-1 text-sm leading-relaxed text-white/80">{c.text}</p>
          </div>
        ))}
        {stage + 1 < chapters.length && <p className="mt-3 text-xs text-mist">Sonraki sayfalar, sıradaki büyük laneti yendiğinde yazılır.</p>}
      </div>
    </div>
  );
}

/** Ekip: who walks with the hunter (four at most), and the tasks taken at the school. */
export function TeamTab() {
  const team = useGameStore((s) => s.team);
  const leave = useGameStore((s) => s.leaveTeam);
  const taken = useGameStore((s) => s.jobs);
  const kills = useGameStore((s) => s.progress.kills);
  return (
    <div className="mt-4 grid gap-6 lg:grid-cols-2" data-testid="team">
      <div>
        <h3 className="font-display text-xl font-bold tracking-wide">
          Ekip ({team.length}/{TEAM_MAX}) + sen
        </h3>
        <p className="text-sm text-mist">Okuldaki avcılar görevleri bitince, büyük lanetler yenilince ekibe katılır. Beşinci kişi sensin.</p>
        {team.length === 0 && <p className="mt-3 rounded-xl bg-white/5 p-3 text-sm text-mist">Ekibinde henüz kimse yok.</p>}
        {team.map((id) => (
          <div key={id} className="mt-3 flex items-center justify-between rounded-xl bg-white/5 p-3 ring-1 ring-white/10" data-testid={`member-${id}`}>
            <div>
              <p className="font-display text-lg font-bold">{memberName(id)}</p>
              <p className="text-xs text-mist">{id in bosses ? `${bosses[id as keyof typeof bosses].title} · ikna edilmiş büyük lanet, çok sert vurur` : 'Cücesi Okulu avcısı'}</p>
            </div>
            <button className="rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-rose-500/40" onClick={() => leave(id)}>
              Çıkar
            </button>
          </div>
        ))}
      </div>
      <div>
        <h3 className="font-display text-xl font-bold tracking-wide">Okul Görevleri</h3>
        <p className="text-sm text-mist">Görevler dağın tepesindeki okulda alınır. Bitince ödülü almak için görevi verenin yanına dön.</p>
        {jobs.map((job) => {
          const entry = taken[job.id];
          const count = entry ? Math.min(job.count, jobKills(job, kills) - entry.base) : 0;
          const state = !entry ? 'Alınmadı' : entry.claimed ? 'Ödül alındı' : count >= job.count ? 'Bitti: ödülü almaya git' : `${count}/${job.count}`;
          return (
            <div key={job.id} className={`mt-3 rounded-xl p-3 ring-1 ${entry && !entry.claimed ? 'bg-amber-400/10 ring-amber-300/40' : 'bg-white/5 ring-white/10'}`} data-testid={`job-${job.id}`}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="font-semibold">{memberName(job.giver)}</p>
                <span className="text-xs text-amber-200">{state}</span>
              </div>
              <p className="mt-1 text-sm text-white/80">{entry ? job.ask : 'Henüz konuşmadın.'}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
