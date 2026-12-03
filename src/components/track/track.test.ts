// @vitest-environment happy-dom
import { ContextProvider } from '@lit/context';
import { afterEach, describe, expect, it } from 'vitest';
import { playerContext } from '../../services/contexts';
import { PLAY_PLAYER, PlayerService } from '../../services/player-service';
import './track';

class TestRoot extends HTMLElement {}
customElements.define('track-test-root', TestRoot);

const mountRows = async (count: number) => {
  const root = new TestRoot();
  const player = new PlayerService();
  new ContextProvider(root, { context: playerContext, initialValue: player });
  document.body.append(root);
  const shadow = root.attachShadow({ mode: 'open' });
  const rows = Array.from({ length: count }, (_, index) => {
    const row = document.createElement('track-in-list') as any;
    row.track = { id: `t${index}`, title: `Track ${index}`, duration: 1000 };
    shadow.append(row);
    return row;
  });
  await Promise.all(rows.map(row => row.updateComplete));

  const renders = new Map<any, number>();
  for (const row of rows) {
    const render = row.render.bind(row);
    row.render = () => {
      renders.set(row, (renders.get(row) ?? 0) + 1);
      return render();
    };
  }
  return { player, rows, renders };
};

const settle = (rows: any[]) =>
  Promise.all(rows.map(row => row.updateComplete));

describe('track-in-list playback updates', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('only re-renders the playing row on playback ticks', async () => {
    const { player, rows, renders } = await mountRows(50);

    for (let tick = 0; tick < 20; tick++) {
      player.publishTrackUpdate({
        track: { ...rows[3].track, isPlaying: true, position: tick * 250 },
        type: PLAY_PLAYER,
      });
      await settle(rows);
    }

    // One render per tick, plus one when the row becomes active.
    expect(renders.get(rows[3])).toBe(21);
    expect(rows.filter(row => renders.has(row) && row !== rows[3])).toEqual([]);
  });

  it('re-renders the previous row once when another track starts', async () => {
    const { player, rows, renders } = await mountRows(5);
    player.publishTrackUpdate({ track: { ...rows[1].track, isPlaying: true } });
    await settle(rows);
    expect(rows[1].isActive).toBe(true);
    const rendersWhileActive = renders.get(rows[1]) ?? 0;

    for (let tick = 0; tick < 3; tick++) {
      player.publishTrackUpdate({
        track: { ...rows[2].track, isPlaying: true },
      });
      await settle(rows);
    }

    expect(rows[1].isActive).toBe(false);
    expect(rows[1].track.isPlaying).toBe(false);
    expect(renders.get(rows[1])).toBe(rendersWhileActive + 1);
    expect(rows[2].isActive).toBe(true);
  });
});
