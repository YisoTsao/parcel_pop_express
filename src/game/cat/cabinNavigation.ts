import { useGame, type Screen } from '../state/gameStore';

let timer: ReturnType<typeof setTimeout> | undefined;

/** Keep the outgoing canvas alive while the camera pushes in and the light fades. */
export function goThroughCabinDoor(screen: Extract<Screen, 'home' | 'cat' | 'shop'>) {
  const game = useGame.getState();
  const app = document.querySelector<HTMLElement>('.app');
  if (!app || game.save.reducedMotion || game.save.graphicsQuality === '2d') {
    game.goto(screen);
    return;
  }
  if (timer) clearTimeout(timer);
  app.dataset.cabinDoor = 'leaving';
  timer = setTimeout(() => {
    if (useGame.getState().screen !== game.screen) {
      delete app.dataset.cabinDoor;
      return;
    }
    const cleanup = () => {
      delete app.dataset.cabinDoor;
      timer = undefined;
    };
    app.dataset.cabinDoor = 'arriving';
    game.goto(screen);
    timer = setTimeout(cleanup, 400);
  }, 235);
}
