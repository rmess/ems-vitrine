import { SHAPES, TILE_COUNT, type Tile } from "../../lib/shapes";
import { drop, isNarrow, lerpTile, phase, place, type Point } from "./motion";
import { FRAGMENT, VERTEX } from "./shader";

const MAX_RATIO = 1.5;

function compile(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/** Anime la matière de l'accueil. Renvoie `false` si WebGL 2 est absent : les dessins fixes restent. */
export function startMatter(stage: HTMLElement, canvas: HTMLCanvasElement): boolean {
  const gl = canvas.getContext("webgl2", { antialias: false, premultipliedAlpha: true });
  const program = gl && compile(gl);
  if (!gl || !program) return false;

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const locations = {
    size: uniform("size"),
    ratio: uniform("ratio"),
    time: uniform("time"),
    blend: uniform("blend"),
    boxes: uniform("boxes"),
    radii: uniform("radii"),
  };

  const steps = [...stage.querySelectorAll<HTMLElement>("[data-shape]")];
  const shapes = steps.map(({ dataset }) => SHAPES[dataset["shape"] as keyof typeof SHAPES]);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const boxes = new Float32Array(TILE_COUNT * 4);
  const radii = new Float32Array(TILE_COUNT);
  let current: Tile[] = [];
  let pointer: Point | null = null;
  let previous = 0;
  let frame = 0;
  let visible = false;

  /** 0 sur l'accueil, puis 1, 2, 3… quand chaque offre occupe l'écran. */
  const progress = (): number => {
    const tops = steps.map((step) => step.getBoundingClientRect().top);
    let index = 0;
    let start = stage.getBoundingClientRect().top;
    for (const top of tops) {
      const span = top - start;
      const offset = canvas.getBoundingClientRect().top;
      if (top > offset) return index + Math.max(0, (offset - start) / span);
      index += 1;
      start = top;
    }
    return index;
  };

  const target = (index: number, step: number, time: number, size: DOMRect): Tile => {
    const shape = shapes[step - 1]?.[index];
    return shape ? place(shape, size) : drop(index, time, size, pointer);
  };

  const draw = (now: number): void => {
    frame = 0;
    const size = canvas.getBoundingClientRect();
    if (size.width === 0 || size.height === 0) return;
    const still = calm.matches;
    const time = still ? 0 : now / 1000;
    const delta = Math.min(0.05, Math.max(0.001, (now - previous) / 1000));
    previous = now;

    const ratio = Math.min(devicePixelRatio, MAX_RATIO);
    const width = Math.round(size.width * ratio);
    const height = Math.round(size.height * ratio);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
    }

    const { from, to, mix } = phase(progress(), steps.length + 1);
    const wanted = Array.from({ length: TILE_COUNT }, (_, index) =>
      lerpTile(target(index, from, time, size), target(index, to, time, size), mix),
    );
    // Chaque tuile rejoint sa place à son rythme : c'est ce retard qui donne l'aspect liquide.
    let gap = 0;
    current = wanted.map((tile, index) => {
      const last = current[index];
      if (!last || still) return tile;
      const next = lerpTile(last, tile, 1 - Math.exp(-delta * (9 - index * 0.7)));
      gap += Math.hypot(tile[0] - next[0], tile[1] - next[1]);
      return next;
    });
    const change = Math.min(1, 4 * mix * (1 - mix) + Math.min(1, gap / size.height));
    current.forEach(([x, y, w, h, r], index) => {
      boxes.set([x, y, w, h], index * 4);
      const round = Math.min(w, h);
      radii[index] = Math.min(round, r + (round - r) * change);
    });

    const drops = from === 0 ? 1 - mix : 0;
    const blend = 1 + size.height * (0.15 * drops + 0.07 * change);
    // Sur mobile le texte défile par-dessus la matière : elle s'efface pendant la transformation.
    canvas.style.opacity = String(isNarrow(size) ? 1 - 0.7 * change * (1 - drops) : 1);
    gl.uniform2f(locations.size, size.width, size.height);
    gl.uniform1f(locations.ratio, ratio);
    gl.uniform1f(locations.time, time);
    gl.uniform1f(locations.blend, blend);
    gl.uniform4fv(locations.boxes, boxes);
    gl.uniform1fv(locations.radii, radii);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!still) request();
  };

  function request(): void {
    if (visible && frame === 0) frame = requestAnimationFrame(draw);
  }

  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? false;
    request();
  }).observe(canvas);
  addEventListener("scroll", request, { passive: true });
  addEventListener("resize", request);
  calm.addEventListener("change", request);
  stage.addEventListener("pointermove", ({ clientX, clientY, pointerType }) => {
    if (pointerType === "touch") return;
    const { left, top } = canvas.getBoundingClientRect();
    pointer = { x: clientX - left, y: clientY - top };
  });
  stage.addEventListener("pointerleave", () => {
    pointer = null;
  });
  canvas.addEventListener("webglcontextlost", () => {
    visible = false;
    delete stage.dataset["live"];
  });
  stage.dataset["live"] = "";
  return true;
}
