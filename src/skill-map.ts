import {
  Component,
  computed,
  input,
  output,
  viewChild,
  ElementRef,
  afterRenderEffect,
  afterNextRender,
  inject,
  DestroyRef,
  signal,
} from "@angular/core";
import { Graph, layout, Point } from "@dagrejs/dagre";
import skills from "./skills.json";
type Skill = (typeof skills)[number];
const byId = new Map(skills.map((s) => [s.id, s]));
const nodeWidth = 188;
export function parents(s: Skill): Skill[] {
  return (s.parents as number[]).map((id) => byId.get(id)!).filter(Boolean);
}
export function children(s: Skill): Skill[] {
  return skills.filter((child) => (child.parents as number[]).includes(s.id));
}
function diagram(selected: Skill, route: boolean) {
  const nodes = new Set<Skill>();
  function visit(s: Skill) {
    if (nodes.has(s)) return;
    nodes.add(s);
    if (route) parents(s).forEach(visit);
    else parents(s).forEach((p) => nodes.add(p));
  }
  if (route) {
    visit(selected);
    children(selected).forEach((c) => nodes.add(c));
  } else skills.filter((s) => s.level === selected.level).forEach(visit);
  const graph = new Graph()
    .setGraph({
      rankdir: "LR",
      nodesep: 10,
      ranksep: 50,
      marginx: 18,
      marginy: 16,
      ranker: "tight-tree",
    })
    .setDefaultEdgeLabel(() => ({}));
  const ordered = skills.filter((s) => nodes.has(s));
  for (const s of ordered)
    graph.setNode(String(s.id), {
      width: nodeWidth,
      height: s.name.length > 34 ? 90 : s.name.length > 18 ? 72 : 52,
    });
  for (const s of ordered)
    for (const p of parents(s))
      if (nodes.has(p)) graph.setEdge(String(p.id), String(s.id));
  layout(graph);
  return {
    width: graph.graph().width,
    height: graph.graph().height,
    nodes: ordered.map((s) => ({
      s,
      width: nodeWidth,
      height: graph.node(String(s.id)).height,
      x: graph.node(String(s.id)).x - nodeWidth / 2,
      y: graph.node(String(s.id)).y - graph.node(String(s.id)).height / 2,
      successor: (s.parents as number[]).includes(selected.id),
    })),
    edges: graph.edges().map((e) => {
      const points: Point[] = graph.edge(e).points;
      return {
        d: points.map(({ x, y }, i) => (i ? "L" : "M") + x + " " + y).join(" "),
        active: e.v === String(selected.id) || e.w === String(selected.id),
      };
    }),
  };
}

@Component({
  selector: "skill-map",
  templateUrl: "./skill-map.html",
  styleUrl: "./skill-map.css",
})
export class SkillMap {
  selected = input.required<Skill>();
  learned = input.required<number[]>();
  choose = output<Skill>();
  route = signal(false);
  scene = computed(() => diagram(this.selected(), this.route()));
  viewport = viewChild.required<ElementRef<HTMLElement>>("viewport");
  private readonly bounds = signal({ width: 0, height: 0 });
  private readonly preference = signal<number | "fit" | "auto">("auto");
  private readonly destroy = inject(DestroyRef);
  private drag?: {
    id: number;
    x: number;
    y: number;
    left: number;
    top: number;
  };
  dragging = signal(false);
  private suppressClick = false;
  zoom = computed(() => {
    const value = this.preference();
    if (typeof value === "number") return value;
    const { width, height } = this.bounds();
    if (!width || !height) return 1;
    const fit = Math.min(
      1,
      (width - 4) / this.scene().width,
      (height - 4) / this.scene().height,
    );
    // Keep dense diagrams legible by default. Fit shows the full overview on demand.
    return value === "fit" ? fit : Math.max(width < 550 ? 0.9 : 0.78, fit);
  });
  pannable = computed(
    () =>
      this.scene().width * this.zoom() > this.bounds().width ||
      this.scene().height * this.zoom() > this.bounds().height,
  );
  parents = parents;
  children = children;
  constructor() {
    afterNextRender(() => {
      const el = this.viewport().nativeElement;
      const resize = new ResizeObserver(() => {
        this.bounds.set({ width: el.clientWidth, height: el.clientHeight });
      });
      resize.observe(el);
      this.destroy.onDestroy(() => resize.disconnect());
    });
    afterRenderEffect(() => {
      const scene = this.scene(),
        scale = this.zoom();
      const node = scene.nodes.find((n) => n.s === this.selected())!;
      const el = this.viewport().nativeElement,
        { width, height } = this.bounds();
      el.scrollTo({
        left: (node.x + node.width / 2) * scale - width / 2,
        top: (node.y + node.height / 2) * scale - height / 2,
      });
    });
  }
  fit() {
    this.preference.set("fit");
  }
  mode(route: boolean) {
    this.route.set(route);
    this.preference.set("auto");
  }
  reset() {
    this.preference.set(1);
  }
  scale(step: number) {
    this.preference.set(Math.max(0.1, Math.min(1.8, this.zoom() + step)));
  }
  beginPan(e: PointerEvent) {
    this.suppressClick = false;
    if (
      !this.pannable() ||
      e.button !== 0 ||
      !e.isPrimary ||
      e.pointerType === "touch"
    )
      return;
    const el = this.viewport().nativeElement;
    this.drag = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      left: el.scrollLeft,
      top: el.scrollTop,
    };
  }
  pan(e: PointerEvent) {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    const dx = e.clientX - this.drag.x,
      dy = e.clientY - this.drag.y;
    const el = this.viewport().nativeElement;
    if (!this.dragging()) {
      if (Math.hypot(dx, dy) < 5 || !e.buttons) return;
      el.setPointerCapture(e.pointerId);
      this.dragging.set(true);
      this.suppressClick = true;
    }
    el.scrollTo(this.drag.left - dx, this.drag.top - dy);
  }
  endPan(e: PointerEvent) {
    if (this.drag?.id !== e.pointerId) return;
    this.drag = undefined;
    this.dragging.set(false);
  }
  activate(event: MouseEvent, s: Skill) {
    if (this.suppressClick && event.detail !== 0) return;
    this.choose.emit(s);
  }
}
