// The site background: a slow field of stars that bend away from the pointer like light around a mass.
// With "reduce motion" set, the stars are drawn once and nothing moves.

const COLORS = ["#C4B5FD", "#A78BFA", "#8B5CF6", "#DDD6FE", "#FFFFFF"];
const LENS_RADIUS = 260;
const LENS_MASS = 140;

interface Star {
  homeX: number; homeY: number; x: number; y: number;
  size: number; vx: number; vy: number; color: string; alpha: number;
}

export function starCount(width: number, height: number): number {
  const target = Math.floor((width * height) / 4500);
  return Math.min(target, width < 700 ? 90 : 220);
}

function createStar(width: number, height: number): Star {
  const homeX = Math.random() * width;
  const homeY = Math.random() * height;
  return {
    homeX, homeY, x: homeX, y: homeY,
    size: Math.random() * 2 + 0.5,
    vx: (Math.random() - 0.5) * 0.15,
    vy: (Math.random() - 0.5) * 0.15,
    color: COLORS[Math.floor(Math.random() * COLORS.length)],
    alpha: Math.random() * 0.7 + 0.3,
  };
}

export function startLens(canvas: HTMLCanvasElement): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  let width = 0;
  let height = 0;
  let stars: Star[] = [];
  let frame = 0;

  function resize(): void {
    const ratio = window.devicePixelRatio || 1;
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context!.setTransform(ratio, 0, 0, ratio, 0, 0);
    pointer.x = pointer.targetX = width / 2;
    pointer.y = pointer.targetY = height / 2;
    stars = Array.from({ length: starCount(width, height) }, () => createStar(width, height));
  }

  function update(star: Star): void {
    star.homeX = (star.homeX + star.vx + width) % width;
    star.homeY = (star.homeY + star.vy + height) % height;
    const dx = pointer.x - star.homeX;
    const dy = pointer.y - star.homeY;
    const distance = Math.hypot(dx, dy);
    if (distance < LENS_RADIUS && distance > 1) {
      const push = (1 - distance / LENS_RADIUS) * LENS_MASS;
      star.x = star.homeX - (dx / distance) * push;
      star.y = star.homeY - (dy / distance) * push;
    } else {
      star.x += (star.homeX - star.x) * 0.05;
      star.y += (star.homeY - star.y) * 0.05;
    }
  }

  function draw(): void {
    const ctx = context!;
    ctx.clearRect(0, 0, width, height);
    for (const star of stars) {
      ctx.globalAlpha = star.alpha;
      ctx.fillStyle = star.color;
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function tick(): void {
    pointer.x += (pointer.targetX - pointer.x) * 0.04;
    pointer.y += (pointer.targetY - pointer.y) * 0.04;
    stars.forEach(update);
    draw();
    frame = requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener("resize", () => {
    resize();
    if (reduceMotion) draw();
  });
  if (reduceMotion) {
    draw();
    return;
  }
  window.addEventListener("pointermove", (event) => {
    pointer.targetX = event.clientX;
    pointer.targetY = event.clientY;
  });
  document.addEventListener("visibilitychange", () => {
    cancelAnimationFrame(frame);
    if (!document.hidden) frame = requestAnimationFrame(tick);
  });
  frame = requestAnimationFrame(tick);
}
