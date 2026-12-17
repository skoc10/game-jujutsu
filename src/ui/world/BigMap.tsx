import { quests } from '../../data/quests';
import { TEACHER } from '../../data/npcs';
import { realms } from '../../data/realms';
import { traps } from '../../data/traps';
import { combat, player, useGameStore } from '../../store/gameStore';
import { keyLabel } from '../../world/bindings';
import { chests, paths, peaks, ruins, villages, WORLD_HALF } from '../../world/layout';
import { remainingItems } from '../../world/quest';

const SIZE = 1000;
const u = (v: number) => ((v + WORLD_HALF) / (WORLD_HALF * 2)) * SIZE;

/** The whole valley on one sheet: settlements, peaks, roads, nests, chests, the current objective and the hunter. */
export function BigMap() {
  const open = useGameStore((s) => s.mapOpen);
  const setMap = useGameStore((s) => s.setMap);
  const stageIndex = useGameStore((s) => s.stage);
  const done = useGameStore((s) => s.done);
  const opened = useGameStore((s) => s.opened);
  const key = useGameStore((s) => s.bindings.map);
  if (!open) return null;
  const stage = quests[stageIndex] ?? quests[quests.length - 1]!;
  const realm = realms[stage.realm];
  const left = remainingItems(stage, done);
  return (
    <div className="pointer-events-auto absolute inset-0 z-20 flex flex-col items-center bg-ink-950/90 p-4 backdrop-blur" data-testid="big-map">
      <div className="flex w-full max-w-4xl items-center justify-between">
        <div>
          <h2 className="font-display text-2xl font-black tracking-wide">Harita · {realm.name}</h2>
          <p className="text-xs text-mist">{realm.text}</p>
        </div>
        <button className="rounded-lg bg-white/10 px-4 py-2 text-sm hover:bg-white/20" onClick={() => setMap(false)}>
          Kapat ({keyLabel(key)})
        </button>
      </div>
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="mt-3 min-h-0 w-full max-w-4xl flex-1 rounded-xl ring-1 ring-white/15" style={{ background: realm.night }}>
        {paths.map(([a, b], i) => (
          <line key={i} x1={u(a.x)} y1={u(a.z)} x2={u(b.x)} y2={u(b.z)} stroke="#8a7a66" strokeWidth={6} strokeLinecap="round" opacity={0.7} />
        ))}
        {peaks.map((p, i) => (
          <g key={i}>
            <rect x={u(p.x0)} y={u(p.z0)} width={u(p.x1) - u(p.x0)} height={u(p.z1) - u(p.z0)} fill={i === 1 && realm.id === 'ice' ? '#bfe6ff' : '#5a6072'} stroke="#cfd6e6" strokeWidth={2} rx={6} />
            <rect x={u(p.stairs.x0)} y={u(Math.min(p.stairs.foot, p.stairs.top))} width={u(p.stairs.x1) - u(p.stairs.x0)} height={Math.abs(u(p.stairs.top) - u(p.stairs.foot))} fill="#a8a294" />
            {i === 1 && (
              <text x={u((p.x0 + p.x1) / 2)} y={u((p.z0 + p.z1) / 2)} fill="#10141c" fontSize={18} textAnchor="middle" fontWeight="bold">
                {realm.id === 'ice' ? 'Buzul' : 'Kartal Tepesi'}
              </text>
            )}
          </g>
        ))}
        {ruins.map((r, i) => (
          <rect key={i} x={u(r.x - r.w / 2)} y={u(r.z - r.d / 2)} width={(r.w / (WORLD_HALF * 2)) * SIZE} height={(r.d / (WORLD_HALF * 2)) * SIZE} fill="#6a6f80" />
        ))}
        {villages.map((v) => (
          <text key={v.name} x={u(v.x)} y={u(v.z) - 8} fill="#ffe6a8" fontSize={22} textAnchor="middle" fontWeight="bold" stroke="#000" strokeWidth={0.6}>
            {v.name}
          </text>
        ))}
        {traps.map((t) => {
          const beaten = combat.traps[t.id]?.state === 'cleared';
          return <circle key={t.id} cx={u(t.x)} cy={u(t.z)} r={t.guardian ? 9 : 6} fill={beaten ? '#4a5060' : t.guardian ? '#ff2d55' : t.spirit ? '#7ad7ff' : '#ff9a3c'} stroke="#000" />;
        })}
        {chests
          .filter((c) => !opened.includes(c.id))
          .map((c) => (
            <rect key={c.id} x={u(c.x) - 6} y={u(c.z) - 5} width={12} height={10} fill="#ffd76a" stroke="#000" />
          ))}
        <circle cx={u(TEACHER.x)} cy={u(TEACHER.z)} r={7} fill="#ffd76a" stroke="#000" />
        {left.map((item) => (
          <g key={item.id}>
            <circle cx={u(item.x)} cy={u(item.z)} r={14} fill="none" stroke="#5ad1ff" strokeWidth={4} />
            <circle cx={u(item.x)} cy={u(item.z)} r={4} fill="#5ad1ff" />
          </g>
        ))}
        {left.length === 0 && (
          <g>
            <circle cx={u(stage.site.x)} cy={u(stage.site.z)} r={18} fill="none" stroke="#ff2d55" strokeWidth={5} />
            <text x={u(stage.site.x)} y={u(stage.site.z) + 38} fill="#ff8aa0" fontSize={20} textAnchor="middle" fontWeight="bold">
              {stage.site.name}
            </text>
          </g>
        )}
        {/* the hunter, pointing the way they face */}
        <g transform={`translate(${u(player.x)} ${u(player.z)}) rotate(${(-player.yaw * 180) / Math.PI + 180})`}>
          <polygon points="0,-18 11,12 0,5 -11,12" fill="#5dffa0" stroke="#000" strokeWidth={2} />
        </g>
      </svg>
      <p className="mt-2 text-xs text-mist">
        <span className="text-emerald-300">▲</span> sen · <span className="text-sky-300">◎</span> görev · <span className="text-orange-300">●</span> yuva · <span className="text-rose-400">●</span> koruyucu ·{' '}
        <span className="text-sky-200">●</span> ruh sunağı · <span className="text-amber-300">■</span> sandık · <span className="text-amber-300">●</span> Hoca
      </p>
    </div>
  );
}
