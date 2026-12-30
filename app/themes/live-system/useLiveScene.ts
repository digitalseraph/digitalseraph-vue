import { onBeforeUnmount, onMounted, reactive, ref, watch, type Ref } from "vue";
import { drawScene, fitCamera, serverAt, type Camera, type Palette } from "./engine/draw";
import type { Colour, Scene } from "./engine/scenes";
import { createSimulation, type Simulation } from "./engine/simulation";

const OUTAGE_NEWS = "Servers are failing at random.";
const COLOURS: Colour[] = ["red", "blue", "green", "brown", "slate", "amber", "navy"];

function readPalette(): Palette {
  const style = getComputedStyle(document.documentElement);
  const token = (name: string): string => style.getPropertyValue(`--ls-${name}`).trim();
  return {
    ground: style.getPropertyValue("--hw-ground").trim(),
    ink: style.getPropertyValue("--hw-ink").trim(),
    rail: token("rail"), railEdge: token("rail-edge"), floor: token("floor"), wall: token("wall"), paper: token("paper"),
    off: token("off"), lamp: token("lamp"), lost: token("lost"),
    colours: Object.fromEntries(COLOURS.map((c) => [c, token(c)])) as Record<Colour, string>,
  };
}

/**
 * Runs a system and draws it on a canvas. It rests while it is paused or out of view. With reduced motion the
 * requests are counted but not drawn, and the picture changes only when a server goes off or comes back.
 */
export function useLiveScene(canvas: Ref<HTMLCanvasElement | null>, scene: () => Scene) {
  const stats = reactive({ answered: 0, lost: 0 });
  const isPaused = ref(false);
  const isOutage = ref(false);
  /** The ids of the servers that are off. */
  const off = ref<string[]>([]);
  const isCalm = ref(false);
  /** What just happened, in words. */
  const news = ref("");

  let sim: Simulation | null = null;
  let camera: Camera | null = null;
  let palette: Palette | null = null;
  let font = "";
  let traffic = 4;
  let frame = 0;
  let last = 0;
  let isVisible = true;
  let time = 0;
  let size: ResizeObserver | undefined;
  let sight: IntersectionObserver | undefined;
  let looks: MutationObserver | undefined;

  const nameOf = (id: string): string => {
    const nodes = sim?.nodes ?? [];
    const node = nodes.find((n) => n.id === id);
    return node?.label ?? nodes.find((n) => n.group && n.group === node?.group && n.label)?.label ?? "A server";
  };

  function resize(): void {
    const el = canvas.value;
    if (!el || !sim) return;
    const { clientWidth: width, clientHeight: height } = el;
    const density = Math.min(window.devicePixelRatio, 2);
    el.width = width * density;
    el.height = height * density;
    camera = fitCamera(sim.scene, width, height);
    paint();
  }

  function paint(): void {
    const ctx = canvas.value?.getContext("2d");
    if (!ctx || !sim || !camera || !palette) return;
    const density = Math.min(window.devicePixelRatio, 2);
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    drawScene(ctx, sim, camera, palette, { time, font, requests: !isCalm.value });
  }

  function report(): void {
    if (!sim) return;
    Object.assign(stats, sim.stats);
    const nowOff = sim.nodes.filter((n) => n.down > 0 && !n.gone).map((n) => n.id);
    if (nowOff.join() !== off.value.join()) {
      const lostNow = nowOff.find((id) => !off.value.includes(id));
      const backNow = off.value.find((id) => !nowOff.includes(id));
      // An outage is announced once and summed up at its end, not server by server.
      if (isOutage.value) news.value = OUTAGE_NEWS;
      else if (lostNow) news.value = sim.hasStandIn(lostNow) ? `${nameOf(lostNow)}: one server is off, another takes over.` : `${nameOf(lostNow)} is off, and nothing can take over.`;
      else if (backNow) news.value = `${nameOf(backNow)} is back.`;
      off.value = nowOff;
      if (isCalm.value || isPaused.value) paint();
    }
    if (isOutage.value && !sim.isOutage && !nowOff.length) {
      isOutage.value = false;
      news.value = `Outage over: ${stats.answered} answered, ${stats.lost} lost.`;
    }
  }

  function loop(now: number): void {
    frame = requestAnimationFrame(loop);
    const elapsed = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!sim || isPaused.value || !isVisible) return;
    sim.advance(elapsed);
    time += elapsed;
    report();
    if (!isCalm.value) paint();
  }

  function load(): void {
    sim = createSimulation(scene(), { animated: !isCalm.value });
    sim.setTraffic(traffic);
    Object.assign(stats, { answered: 0, lost: 0 });
    off.value = [];
    isOutage.value = false;
    news.value = "";
    palette = readPalette();
    font = canvas.value ? getComputedStyle(canvas.value).fontFamily : "";
    resize();
  }

  onMounted(() => {
    isCalm.value = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    load();
    size = new ResizeObserver(resize);
    size.observe(canvas.value!);
    sight = new IntersectionObserver(([entry]) => (isVisible = entry!.isIntersecting));
    sight.observe(canvas.value!);
    // The mode and the colour of the page are attributes of <html>.
    looks = new MutationObserver(() => {
      palette = readPalette();
      paint();
    });
    looks.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme", "data-tone"] });
    void document.fonts.ready.then(paint);
    last = performance.now();
    frame = requestAnimationFrame(loop);
  });
  onBeforeUnmount(() => {
    cancelAnimationFrame(frame);
    size?.disconnect();
    sight?.disconnect();
    looks?.disconnect();
  });
  watch(scene, load);

  return {
    stats, isPaused, isOutage, off, news, isCalm,
    switchOff(id: string): void {
      if (sim?.switchOff(id)) report();
    },
    /** Switches off the server at a place of the canvas. */
    pressAt(event: MouseEvent): void {
      const hit = sim && camera && serverAt(sim, camera, [event.offsetX, event.offsetY]);
      if (hit && sim!.switchOff(hit.id)) report();
    },
    hasServerAt: (event: MouseEvent): boolean => !!(sim && camera && serverAt(sim, camera, [event.offsetX, event.offsetY])),
    setTraffic(value: number): void {
      traffic = value;
      sim?.setTraffic(value);
    },
    startOutage(): void {
      if (isOutage.value) return;
      sim?.startOutage();
      isOutage.value = true;
      isPaused.value = false;
      news.value = OUTAGE_NEWS;
    },
  };
}
