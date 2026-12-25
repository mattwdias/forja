/** O pedaço da YouTube IFrame API que o app usa. */
export interface YouTubePlayer {
  playVideo(): void; pauseVideo(): void; setVolume(volume: number): void; destroy(): void;
  loadVideoById(video: { videoId: string }): void; cueVideoById(video: { videoId: string }): void;
}
interface PlayerOptions {
  width?: number; height?: number; videoId: string; playerVars: Record<string, string | number>;
  events: { onReady?(event: { target: YouTubePlayer }): void; onStateChange?(event: { data: number }): void; onError?(): void };
}
interface YouTubeApi { Player: new (element: HTMLElement, options: PlayerOptions) => YouTubePlayer }
declare global { interface Window { YT?: Partial<YouTubeApi>; onYouTubeIframeAPIReady?: () => void } }

/** Estados que o player avisa em onStateChange. */
export const YouTubeState = { ended: 0, playing: 1 } as const;

let api: Promise<YouTubeApi> | null = null;
function loadApi(): Promise<YouTubeApi> {
  return (api ??= new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT as YouTubeApi);
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.onerror = () => { api = null; script.remove(); reject(new Error('O YouTube não respondeu.')); }; // a próxima vez tenta de novo
    document.head.appendChild(script);
  }));
}

export function playerVars(extra: Record<string, string | number>): Record<string, string | number> {
  return { rel: 0, modestbranding: 1, playsinline: 1, iv_load_policy: 3, origin: location.origin, ...extra };
}
/** Troca o elemento pelo player do YouTube (o script do site é baixado na primeira vez). */
export async function createPlayer(element: HTMLElement, options: PlayerOptions): Promise<YouTubePlayer> {
  const { Player } = await loadApi();
  return new Player(element, options);
}
