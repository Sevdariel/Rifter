import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import type { ReplayClip, ReplayPosition, ReplayTimelineEvent, ReplayWard } from '@rifter/analysis';

const MAP_MIN = 0;
const MAP_MAX = 15000;
const CANVAS_SIZE = 640;

/** Canvas player for full-tier post-match fragments. It renders only the player's own completed replay clip. */
@Component({
  selector: 'rif-replay-player',
  templateUrl: './replay-player.html',
  styleUrl: './replay-player.scss',
  host: {
    role: 'group',
    '[attr.aria-label]': 'ariaLabel()',
    tabindex: '0',
    '(keydown)': 'onKeydown($event)',
  },
})
export class ReplayPlayer {
  public readonly clip = input.required<ReplayClip>();
  public readonly targetParticipantId = input<number>();
  public readonly ariaLabel = input('2D replay player');
  public readonly timeChange = output<number>();

  protected readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  protected readonly playing = signal(false);
  protected readonly timeMs = signal(0);
  protected readonly durationMs = computed(() => this.clip().durationMs);
  protected readonly progress = computed(() => `${formatTime(this.timeMs())} / ${formatTime(this.durationMs())}`);
  protected readonly events = computed(() =>
    this.clip().events.map((event) => ({
      event,
      text: `${formatTime(Math.max(0, event.t - this.clip().source.start))}: ${this.describeEvent(event)}`,
    })),
  );

  private animationFrame: number | undefined;
  private lastFrameAt: number | undefined;

  public constructor() {
    effect(() => {
      this.clip();
      untracked(() => this.reset());
    });
    afterRenderEffect(() => {
      this.clip();
      this.timeMs();
      this.targetParticipantId();
      this.draw();
    });
  }

  protected toggle(): void {
    if (this.playing()) {
      this.pause();
      return;
    }
    if (this.timeMs() >= this.durationMs()) this.setTime(0);
    this.playing.set(true);
    this.lastFrameAt = undefined;
    this.animationFrame = requestAnimationFrame((now) => this.tick(now));
  }

  protected seek(event: Event): void {
    this.pause();
    this.setTime(Number((event.target as HTMLInputElement).value));
  }

  protected seekRelative(deltaMs: number): void {
    this.setTime(this.timeMs() + deltaMs);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return;
    if (event.key === ' ' || event.key === 'k') {
      event.preventDefault();
      this.toggle();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      this.seekRelative(-5000);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      this.seekRelative(5000);
    }
  }

  protected describeEvent(event: ReplayTimelineEvent): string {
    const actor = this.participantName(event.participantId);
    const victim = this.participantName(event.victimId);
    switch (event.kind) {
      case 'champion-kill':
        return victim ? `${actor} killed ${victim}` : (event.label ?? 'Champion kill');
      case 'ward-placed':
        return `${actor} placed a ward`;
      case 'ward-destroyed':
        return `${actor} destroyed a ward`;
      case 'elite-monster-kill':
        return event.label ? `${actor} secured ${event.label}` : `${actor} secured an objective`;
      case 'building-kill':
        return event.label ? `${actor} destroyed ${event.label}` : `${actor} destroyed a building`;
      default:
        return event.label ?? 'Replay event';
    }
  }

  protected ngOnDestroy(): void {
    this.pause();
  }

  private reset(): void {
    this.pause();
    this.setTime(0);
  }

  private pause(): void {
    this.playing.set(false);
    this.lastFrameAt = undefined;
    if (this.animationFrame !== undefined) cancelAnimationFrame(this.animationFrame);
    this.animationFrame = undefined;
  }

  private tick(now: number): void {
    if (!this.playing()) return;
    if (this.lastFrameAt !== undefined) this.setTime(this.timeMs() + now - this.lastFrameAt);
    this.lastFrameAt = now;
    if (this.timeMs() >= this.durationMs()) {
      this.setTime(this.durationMs());
      this.pause();
      return;
    }
    this.animationFrame = requestAnimationFrame((next) => this.tick(next));
  }

  private setTime(value: number): void {
    const time = Math.max(0, Math.min(this.durationMs(), Math.round(value)));
    if (time !== this.timeMs()) {
      this.timeMs.set(time);
      this.timeChange.emit(time);
    }
  }

  private draw(): void {
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;
    const clip = this.clip();
    const absoluteTime = clip.source.start + this.timeMs();

    context.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    context.fillStyle = '#102417';
    context.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
    this.drawMap(context);

    for (const ward of clip.wards) {
      if (wardIsActive(ward, absoluteTime)) this.drawWard(context, ward);
    }
    for (const position of this.positionsAt(absoluteTime)) {
      this.drawPlayer(context, position);
    }
    this.drawTime(context);
  }

  private drawMap(context: CanvasRenderingContext2D): void {
    context.strokeStyle = 'rgba(220, 235, 210, 0.2)';
    context.lineWidth = 2;
    context.strokeRect(2, 2, CANVAS_SIZE - 4, CANVAS_SIZE - 4);
    context.beginPath();
    context.moveTo(0, CANVAS_SIZE);
    context.lineTo(CANVAS_SIZE, 0);
    context.stroke();
    context.fillStyle = 'rgba(80, 130, 190, 0.2)';
    context.fillRect(0, CANVAS_SIZE - 116, 116, 116);
    context.fillStyle = 'rgba(190, 80, 80, 0.2)';
    context.fillRect(CANVAS_SIZE - 116, 0, 116, 116);
  }

  private drawWard(context: CanvasRenderingContext2D, ward: ReplayWard): void {
    const { x, y } = project(ward.x, ward.y);
    context.fillStyle = ward.team === 100 ? '#f0d264' : '#c383ff';
    context.beginPath();
    context.rect(x - 4, y - 4, 8, 8);
    context.fill();
  }

  private drawPlayer(context: CanvasRenderingContext2D, position: ReplayPosition): void {
    const participant = this.clip().participants.find((entry) => entry.participantId === position.participantId);
    if (!participant) return;
    const { x, y } = project(position.x, position.y);
    const target = position.participantId === this.targetParticipantId();
    context.fillStyle = participant.team === 100 ? '#42a5f5' : '#ef5350';
    context.strokeStyle = target ? '#ffffff' : 'rgba(255,255,255,0.45)';
    context.lineWidth = target ? 4 : 2;
    context.beginPath();
    context.arc(x, y, target ? 10 : 8, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.fillStyle = '#ffffff';
    context.font = '16px sans-serif';
    context.textAlign = 'center';
    context.fillText(participant.championName.slice(0, 2).toUpperCase(), x, y - 14);
  }

  private drawTime(context: CanvasRenderingContext2D): void {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(10, 10, 116, 30);
    context.fillStyle = '#ffffff';
    context.font = '18px sans-serif';
    context.textAlign = 'left';
    context.fillText(formatTime(this.timeMs()), 20, 32);
  }

  private positionsAt(absoluteTime: number): ReplayPosition[] {
    const positions = this.clip().positions;
    const result: ReplayPosition[] = [];
    for (const participant of this.clip().participants) {
      const own = positions.filter((position) => position.participantId === participant.participantId);
      const nextIndex = own.findIndex((position) => position.t >= absoluteTime);
      if (nextIndex === -1) {
        const last = own.at(-1);
        if (last) result.push(last);
        continue;
      }
      const next = own[nextIndex];
      const previous = nextIndex > 0 ? own[nextIndex - 1] : undefined;
      if (!previous || next.t === absoluteTime || next.t === previous.t) {
        result.push(next);
        continue;
      }
      const ratio = (absoluteTime - previous.t) / (next.t - previous.t);
      result.push({
        t: absoluteTime,
        participantId: participant.participantId,
        x: previous.x + (next.x - previous.x) * ratio,
        y: previous.y + (next.y - previous.y) * ratio,
      });
    }
    return result;
  }

  private participantName(participantId: number | undefined): string {
    if (participantId === undefined) return 'A player';
    return (
      this.clip().participants.find((participant) => participant.participantId === participantId)?.championName ??
      `Player ${participantId}`
    );
  }
}

function project(x: number, y: number): { x: number; y: number } {
  return {
    x: ((x - MAP_MIN) / (MAP_MAX - MAP_MIN)) * CANVAS_SIZE,
    y: CANVAS_SIZE - ((y - MAP_MIN) / (MAP_MAX - MAP_MIN)) * CANVAS_SIZE,
  };
}

function wardIsActive(ward: ReplayWard, time: number): boolean {
  return ward.t <= time && (ward.destroyedAt ?? ward.expiresAt ?? Number.POSITIVE_INFINITY) >= time;
}

function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  return `${Math.floor(totalSeconds / 60)}:${String(totalSeconds % 60).padStart(2, '0')}`;
}
