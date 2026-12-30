import { describe, expect, it } from "vitest";
import { layerOf, skillsOf, sortIntoLayers } from "~/themes/x-ray/engine/layers";

describe("the layers of a stack", () => {
  it.each([
    ["HTML5", "page"], ["TypeScript", "page"], ["Vue 3", "components"], ["Storybook.js", "components"], ["Vite", "components"],
    ["Laravel", "api"], [".NET (C#)", "api"], ["Java", "api"], ["MySQL", "data"], ["ElasticSearch", "data"], ["SQL Server", "data"],
    ["Kubernetes", "platform"], ["AWS (EC2, RDS)", "platform"], ["GitHub Actions", "platform"],
  ])("%s belongs to %s", (name, layer) => expect(layerOf(name)).toBe(layer));

  it("leaves out what is in no layer", () => {
    expect(layerOf("Jira")).toBeNull();
    expect(Object.values(sortIntoLayers(["Jira", "Confluence"])).flat()).toEqual([]);
  });

  it("names each technology once", () => {
    expect(sortIntoLayers(["Docker", "Docker", "Redis"])).toEqual({ page: [], components: [], api: [], data: ["Redis"], platform: ["Docker"] });
  });

  it("takes the skills of the résumé without the ways of working", () => {
    const skills = [{ group: "Languages", items: ["PHP"] }, { group: "Methodologies", items: ["Agile"] }];
    expect(skillsOf({ skills } as never)).toEqual(["PHP"]);
    expect(skillsOf(null)).toEqual([]);
  });
});
