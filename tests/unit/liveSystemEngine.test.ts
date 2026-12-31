import { describe, expect, it } from "vitest";
import { commitsOf, shortHash } from "~/themes/live-system/engine/commits";
import { DRAWINGS, MISSING_PAGE, plainScene, type Scene } from "~/themes/live-system/engine/scenes";
import { createSimulation, DOWNTIME, type Simulation } from "~/themes/live-system/engine/simulation";

/** The same "random" numbers on every run. */
function seeded(seed = 7): () => number {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
}
const start = (scene: Scene): Simulation => createSimulation(scene, { random: seeded(), animated: false });
function run(sim: Simulation, seconds: number): void {
  for (let t = 0; t < seconds; t += 1 / 60) sim.step(1 / 60);
}
const sceneOf = (company: string): Scene => DRAWINGS.find((d) => d.company.test(company))!.scene;
const job = (company: string, begin: string, more = {}) => ({
  role: "Engineer", company, location: "Remote", start: begin, end: "present", bullets: ["Built it"], tech: ["Vue"], ...more,
});

describe("the simulated systems", () => {
  it.each(DRAWINGS.map((d) => [d.subject, d.scene] as const))("answers every request while all runs: %s", (_name, scene) => {
    const sim = start(scene);
    run(sim, 40);
    expect(sim.stats.answered).toBeGreaterThan(5);
    expect(sim.stats.lost).toBe(0);
  });

  it.each(DRAWINGS.map((d) => [d.subject, d.scene] as const))("has a node for every step of a flow: %s", (_name, scene) => {
    const names = new Set(scene.nodes.flatMap((n) => [n.id, n.group]));
    expect(scene.flows.flatMap((f) => f.path).filter((name) => !names.has(name))).toEqual([]);
  });

  it("loses requests when the only server is off, and answers again when it is back", () => {
    const sim = start(sceneOf("Creative Loafing"));
    run(sim, 10);
    expect(sim.switchOff("app")).toBe(true);
    expect(sim.switchOff("app")).toBe(false);
    expect(sim.hasStandIn("app")).toBe(false);
    run(sim, DOWNTIME);
    expect(sim.stats.lost).toBeGreaterThan(0);
    const { answered } = sim.stats;
    run(sim, 20);
    expect(sim.stats.answered).toBeGreaterThan(answered);
  });

  it("loses nothing when a server with a stand-in is off", () => {
    const sim = start(sceneOf("Cox Communications, Inc."));
    run(sim, 10);
    for (const id of ["front-0", "api-1", "api-2"]) sim.switchOff(id);
    expect(sim.hasStandIn("api-1")).toBe(true);
    run(sim, 20);
    expect(sim.stats.lost).toBe(0);
    expect(sim.stats.answered).toBeGreaterThan(5);
  });

  it("counts a server that is still starting as a stand-in, but not one that is off", () => {
    const sim = createSimulation(sceneOf("Cox Communications, Inc."), { random: seeded() });
    const [first, ...others] = sim.members("api").map((n) => n.id);
    sim.switchOff(first!);
    expect(sim.hasStandIn(first!)).toBe(true);
    for (const id of others) sim.switchOff(id);
    expect(sim.hasStandIn(first!)).toBe(false);
  });

  it("keeps trouble in one environment", () => {
    const sim = start(sceneOf("Thrivee Inc."));
    run(sim, 5);
    sim.switchOff("Staging");
    for (let t = 0; t < DOWNTIME; t += 1 / 60) {
      sim.step(1 / 60);
      for (const r of sim.requests) if (r.fading !== null) expect(r.flow.path).toContain("Staging");
    }
  });

  it("an outage hurts an early system more than today's", () => {
    const lostIn = (company: string): number => {
      const sim = start(sceneOf(company));
      run(sim, 8);
      sim.startOutage();
      run(sim, 20);
      expect(sim.isOutage).toBe(false);
      return sim.stats.lost;
    };
    expect(lostIn("Creative Loafing")).toBeGreaterThan(lostIn("Cox"));
  });

  it.each([60, 90, 120, 144, 240])("takes as long as the clock says on a screen of %i Hz", (hertz) => {
    const sim = start(sceneOf("Creative Loafing"));
    sim.switchOff("app");
    for (let frame = 0; frame < hertz * 3; frame++) sim.advance(1 / hertz);
    expect(sim.nodes.find((n) => n.id === "app")!.down).toBeCloseTo(DOWNTIME - 3, 1);
  });

  it("switches off servers only", () => {
    const sim = start(sceneOf("Creative Loafing"));
    expect(sim.switchOff("db")).toBe(false);
    expect(sim.switchOff("nothing")).toBe(false);
  });

  it("never answers for a page that does not exist", () => {
    const sim = start(MISSING_PAGE);
    run(sim, 60);
    expect(sim.stats.answered).toBe(0);
    expect(sim.stats.lost).toBeGreaterThan(3);
  });
});

describe("the résumé as commits", () => {
  const log = commitsOf(
    [job("Creative Loafing", "2013-04"), job("PPR Inc.", "2014-01", { freelance: true }), job("Somebody New", "2030-01"), job("Cox", "2021-05")],
    ["01-jump"],
  );

  it("is newest first, and the newest is HEAD", () => {
    expect(log.map((c) => c.job.company)).toEqual(["Somebody New", "Cox", "PPR Inc.", "Creative Loafing"]);
    expect(log.map((c) => c.isHead)).toEqual([true, false, false, false]);
    expect(log.map((c) => c.isFreelance)).toEqual([false, false, true, false]);
  });

  it("links a case study only when it is published", () => {
    expect(log.map((c) => c.work)).toEqual([null, "01-jump", null, null]);
  });

  it("gives a job without a drawing a message and a plain system", () => {
    expect(log[0]!.subject).toBe("Join Somebody New as Engineer");
    expect(log[0]!.scene).toEqual(plainScene("Somebody New"));
  });

  it("tells two jobs at one company apart, and the project once", () => {
    const twice = commitsOf([job("Cox", "2024-01", { role: "Lead" }), job("Cox", "2021-05"), job("Cox", "2021-05", { role: "Intern" })], ["01-jump"]);
    expect(new Set(twice.map((c) => c.hash)).size).toBe(3);
    expect(twice.map((c) => c.work)).toEqual(["01-jump", null, null]);
    expect(twice[1]!.subject).toBe("Join Cox as Engineer");
  });

  it("has a hash per job that stays the same", () => {
    expect(new Set(log.map((c) => c.hash)).size).toBe(4);
    expect(log.every((c) => /^[0-9a-f]{7}$/.test(c.hash))).toBe(true);
    expect(shortHash("a")).toBe(shortHash("a"));
  });
});
