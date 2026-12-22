import { useCallback, useMemo, useRef, useState } from 'react';
import { Chip, HudInput, Modal, Tag } from '@/components/hud';
import { MUSCLE_GROUPS, MUSCLE_LABEL, type MuscleGroup } from '@/data/muscles';
import { useExercises } from '@/hooks/useLive';
import { filterExercises } from '@/lib/exerciseSearch';

interface Props {
  open: boolean;
  onClose: () => void;
  onPick: (exerciseId: string) => void;
}

export function ExercisePicker({ open, onClose, onPick }: Props) {
  const exercises = useExercises();
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | 'all'>('all');
  const inputRef = useRef<HTMLInputElement>(null);

  const handleClose = useCallback(() => {
    setQ('');
    setMuscle('all');
    onClose();
  }, [onClose]);

  const filtered = useMemo(
    () => filterExercises(exercises, { query: q, muscle, limit: 80 }),
    [exercises, q, muscle],
  );

  const dismissKeyboard = () => {
    if (document.activeElement === inputRef.current) {
      inputRef.current?.blur();
    }
  };

  return (
    <Modal open={open} onClose={handleClose} title="Add Exercise" wide align="top" fillHeight>
      <div className="relative shrink-0">
        <HudInput
          ref={inputRef}
          placeholder="Search…"
          aria-label="Search exercises"
          enterKeyHint="search"
          className={q ? 'pr-9' : ''}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
          autoFocus
        />
        {q && (
          <button
            type="button"
            onClick={() => {
              setQ('');
              inputRef.current?.focus();
            }}
            aria-label="Clear search"
            className="mono absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[3px] text-[var(--ink-faint)] hover:text-[var(--cyan)]"
          >
            ✕
          </button>
        )}
      </div>

      <div className="mt-2.5 flex shrink-0 gap-1.5 overflow-x-auto pb-1">
        <Chip active={muscle === 'all'} onClick={() => setMuscle('all')}>
          All
        </Chip>
        {MUSCLE_GROUPS.map((m) => (
          <Chip key={m} active={muscle === m} onClick={() => setMuscle(m)}>
            {MUSCLE_LABEL[m]}
          </Chip>
        ))}
      </div>

      <div
        className="mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onTouchMove={dismissKeyboard}
      >
        {filtered.length === 0 ? (
          <p className="py-8 text-center text-[12.5px] text-[var(--ink-faint)]">
            No matching exercises. Try another name, muscle, or equipment.
          </p>
        ) : (
          <ul className="flex flex-col gap-1.5 pb-1">
            {filtered.map((e) => (
              <li key={e.id}>
                <button
                  onClick={() => {
                    onPick(e.id);
                    handleClose();
                  }}
                  className="chamfer flex w-full items-center justify-between gap-2 border border-[var(--line)] bg-[rgba(120,200,255,0.03)] px-3 py-2.5 text-left transition-colors hover:border-[var(--cyan)] hover:bg-[rgba(56,225,255,0.06)]"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-[13px] text-[var(--ink)]">{e.name}</span>
                    <span className="mono block text-[10px] uppercase text-[var(--ink-faint)]">
                      {e.equipment}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1">
                    {e.primaryMuscles.slice(0, 2).map((m) => (
                      <Tag key={m}>{MUSCLE_LABEL[m]}</Tag>
                    ))}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
