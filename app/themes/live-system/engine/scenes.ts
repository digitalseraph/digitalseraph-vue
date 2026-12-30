/** What a drawing is made of. It names only what the résumé and the case studies name; how many servers there are is made up. */
export type NodeKind = "server" | "screen" | "phone" | "shop" | "box" | "gateway" | "store";
export type Colour = "red" | "blue" | "green" | "brown" | "slate" | "amber" | "navy";
/** The colour of the page while a system is checked out; the values are in tokens.css. */
export type Tone = "yellow" | "coral" | "sand" | "mint" | "peach" | "sky" | "rose" | "olive" | "leaf";

export interface SceneNode {
  id: string;
  /** Place on the floor, in floor units. */
  x: number;
  y: number;
  kind: NodeKind;
  colour: Colour;
  label?: string;
  /** Servers of one group stand in for each other. */
  group?: string;
  small?: boolean;
  /** A server that never comes back. */
  gone?: boolean;
}

/** The way of a request: node ids or group names, first the sender. */
export interface Flow {
  colour: Colour;
  path: string[];
}

export interface Scene {
  tone: Tone;
  nodes: SceneNode[];
  flows: Flow[];
  /** Walls around a part of the floor: x1, y1, x2, y2. */
  walls?: [number, number, number, number][];
  /** More than 1 for a system that is drawn with more requests. */
  busy?: number;
}

export interface Drawing {
  /** Finds the job in the résumé by its company. */
  company: RegExp;
  /** The commit message. */
  subject: string;
  /** The project that tells more, by its address part. */
  work?: string;
  scene: Scene;
}

const node = (id: string, x: number, y: number, kind: NodeKind, colour: Colour, more: Partial<SceneNode> = {}): SceneNode => ({
  id, x, y, kind, colour, ...more,
});

const LANES = [
  { label: "Development", colour: "green", y: -3.4 },
  { label: "Staging", colour: "amber", y: 0 },
  { label: "Production", colour: "red", y: 3.4 },
] as const;

const SERVICES = [
  { label: "Service 1", colour: "blue", y: -3 },
  { label: "Service 2", colour: "brown", y: 0 },
  { label: "Service 3", colour: "green", y: 3 },
] as const;

export const DRAWINGS: readonly Drawing[] = [
  {
    company: /\bcox\b/i,
    subject: "Rewrite Jump in Vue 3 and move it to Kubernetes",
    work: "01-jump",
    scene: {
      tone: "yellow",
      busy: 1.5,
      nodes: [
        node("users", 0, 0, "screen", "navy", { label: "Employees" }),
        node("gateway", 3.4, 0, "gateway", "navy"),
        ...[0, 1, 2].map((i) => node(`front-${i}`, 6.8 + i * 1.5, -2.3, "server", "green", { group: "front", label: i === 2 ? "Front end" : undefined })),
        ...[0, 1, 2].map((i) => node(`api-${i}`, 6.8 + i * 1.5, 2.3, "server", "blue", { group: "api", label: i === 2 ? "API" : undefined })),
        node("db", 13.6, 2.3, "store", "slate", { label: "Database" }),
      ],
      flows: [
        { colour: "green", path: ["users", "gateway", "front"] },
        { colour: "blue", path: ["users", "gateway", "api", "db"] },
        { colour: "blue", path: ["users", "gateway", "api", "db"] },
      ],
    },
  },
  {
    company: /us service animals/i,
    subject: "Split one big app into services",
    scene: {
      tone: "leaf",
      nodes: [
        node("users", 0, 0, "screen", "navy", { label: "Customers" }),
        node("gateway", 3.4, 0, "gateway", "navy"),
        ...SERVICES.flatMap(({ label, colour, y }) => [
          node(`${label}-1`, 7, y, "server", colour, { group: label }),
          node(`${label}-2`, 8.5, y, "server", colour, { group: label, label }),
          node(`${label}-db`, 12.4, y, "store", "slate", { small: true }),
        ]),
      ],
      flows: SERVICES.map(({ label, colour }) => ({ colour, path: ["users", "gateway", label, `${label}-db`] })),
    },
  },
  {
    company: /libertas/i,
    subject: "Open the first API for outside lenders",
    scene: {
      tone: "olive",
      nodes: [
        node("lendio", 0, -2, "box", "green", { label: "Lendio" }),
        node("others", 0, 2, "box", "amber", { label: "Other lenders" }),
        node("api", 5.2, 0, "server", "blue", { label: "Lender API" }),
        node("db", 9.8, 0, "store", "slate", { label: "Database" }),
      ],
      flows: [
        { colour: "green", path: ["lendio", "api", "db"] },
        { colour: "amber", path: ["others", "api", "db"] },
      ],
    },
  },
  {
    company: /thrivee/i,
    subject: "Wall off every environment",
    work: "02-thrivee",
    scene: {
      tone: "rose",
      busy: 1.3,
      nodes: LANES.flatMap(({ label, colour, y }) => [
        node(`${label}-in`, 0, y, "screen", "navy"),
        node(label, 4, y, "server", colour, { label }),
        node(`${label}-db`, 8, y, "store", "slate"),
      ]),
      flows: LANES.map(({ label, colour }) => ({ colour, path: [`${label}-in`, label, `${label}-db`] })),
      walls: LANES.map(({ y }) => [-1.3, y - 1.35, 9.6, y + 1.35]),
    },
  },
  {
    company: /huddle|gofan/i,
    subject: "Put the whole stack in one container",
    work: "03-gofan",
    scene: {
      tone: "sky",
      nodes: [
        node("engineer", -1.5, 0, "screen", "navy", { label: "Engineer" }),
        node("app", 4.4, 0, "server", "green", { label: "GoFan" }),
        node("postgres", 8.4, -2.6, "server", "blue", { label: "Postgres" }),
        node("redis", 8.4, 0, "server", "red", { label: "Redis" }),
        node("search", 8.4, 2.6, "server", "amber", { label: "ElasticSearch" }),
      ],
      flows: [
        { colour: "blue", path: ["engineer", "app", "postgres"] },
        { colour: "red", path: ["engineer", "app", "redis"] },
        { colour: "amber", path: ["engineer", "app", "search"] },
      ],
      walls: [[2.7, -4.1, 10.1, 4.1]],
    },
  },
  {
    company: /white sunrise/i,
    subject: "Take TRPZ to web, mobile and live payments",
    work: "04-trpz",
    scene: {
      tone: "peach",
      nodes: [
        node("web", 0, -2, "screen", "navy", { label: "Web" }),
        node("mobile", 0, 2, "phone", "navy", { label: "Mobile" }),
        node("app", 5, 0, "server", "brown", { label: "TRPZ" }),
        node("payments", 9.6, -2.4, "box", "green", { label: "Payments" }),
        node("db", 9.6, 2.4, "store", "slate", { label: "Database" }),
      ],
      flows: [
        { colour: "brown", path: ["web", "app", "db"] },
        { colour: "red", path: ["mobile", "app", "payments"] },
      ],
    },
  },
  {
    company: /springbot/i,
    subject: "Connect many shops to one platform",
    scene: {
      tone: "mint",
      nodes: [
        node("magento", 0, -3, "shop", "brown", { label: "Magento" }),
        node("shopify", 0, 0, "shop", "green", { label: "Shopify" }),
        node("bigcommerce", 0, 3, "shop", "blue", { label: "BigCommerce" }),
        node("app", 5.5, 0, "server", "navy", { label: "Springbot" }),
        node("db", 10, 0, "store", "slate", { label: "Database" }),
      ],
      flows: [
        { colour: "brown", path: ["magento", "app", "db"] },
        { colour: "green", path: ["shopify", "app", "db"] },
        { colour: "blue", path: ["bigcommerce", "app", "db"] },
      ],
    },
  },
  {
    company: /professional photographic|\bppr\b/i,
    subject: "Run a camera shop on one Magento platform",
    scene: {
      tone: "sand",
      nodes: [
        node("site", 0, -2, "screen", "navy", { label: "Web shop" }),
        node("counter", 0, 2, "shop", "red", { label: "Shop counter" }),
        node("app", 5, 0, "server", "brown", { label: "Magento" }),
        node("db", 9.6, 0, "store", "slate", { label: "Stock and rentals" }),
      ],
      flows: [
        { colour: "blue", path: ["site", "app", "db"] },
        { colour: "red", path: ["counter", "app", "db"] },
      ],
    },
  },
  {
    company: /creative loafing|southcomm/i,
    subject: "Build Editorial to replace a rented tool",
    work: "05-editorial",
    scene: {
      tone: "coral",
      nodes: [
        node("editors", 0, 0, "screen", "navy", { label: "Editors" }),
        node("app", 5, 0, "server", "slate", { label: "Editorial" }),
        node("db", 10, 0, "store", "slate", { label: "Database" }),
      ],
      flows: [{ colour: "slate", path: ["editors", "app", "db"] }],
    },
  },
];

/** For a job without a drawing of its own. */
export function plainScene(company: string): Scene {
  return {
    tone: "sky",
    nodes: [
      node("users", 0, 0, "screen", "navy", { label: "Users" }),
      node("app", 5, 0, "server", "blue", { label: company }),
      node("db", 10, 0, "store", "slate", { label: "Database" }),
    ],
    flows: [{ colour: "blue", path: ["users", "app", "db"] }],
  };
}

/** The error page: the server of a page that does not exist. */
export const MISSING_PAGE: Scene = {
  tone: "rose",
  nodes: [
    node("you", 0, 0, "screen", "navy", { label: "You" }),
    node("page", 5, 0, "server", "red", { label: "This page", gone: true }),
    node("db", 10, 0, "store", "slate", { label: "Database" }),
  ],
  flows: [{ colour: "red", path: ["you", "page", "db"] }],
};
