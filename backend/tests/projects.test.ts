import { describe, expect, it } from "vitest";
import { resolveProjectState } from "../src/admin.routes";
import { projectInputSchema } from "../../shared/schema";

describe("resolveProjectState", () => {
  it("new projects default to Planning at 0%", () => {
    expect(resolveProjectState({})).toEqual({
      status: "Planning",
      completionPercentage: 0,
    });
  });

  it("100% sets Completed", () => {
    expect(resolveProjectState({ completionPercentage: 100 })).toEqual({
      status: "Completed",
      completionPercentage: 100,
    });
  });

  it("status Completed alone sets 100%", () => {
    const current = {
      status: "In Progress" as const,
      completionPercentage: 40,
    };
    expect(resolveProjectState({ status: "Completed" }, current)).toEqual({
      status: "Completed",
      completionPercentage: 100,
    });
  });

  it("raising a Planning project above 0% moves it to In Progress", () => {
    expect(resolveProjectState({ completionPercentage: 40 }).status).toBe(
      "In Progress",
    );
  });

  it("lowering a Completed project moves it out of Completed", () => {
    const done = { status: "Completed" as const, completionPercentage: 100 };
    expect(resolveProjectState({ completionPercentage: 60 }, done).status).toBe(
      "In Progress",
    );
    expect(resolveProjectState({ completionPercentage: 0 }, done).status).toBe(
      "Planning",
    );
  });

  it("rejects Completed with a percentage below 100", () => {
    expect(() =>
      resolveProjectState({ status: "Completed", completionPercentage: 80 }),
    ).toThrow();
  });

  it("rejects 100% with a status other than Completed", () => {
    expect(() =>
      resolveProjectState({ status: "In Progress", completionPercentage: 100 }),
    ).toThrow();
  });

  it("rejects Planning above 0%", () => {
    expect(() =>
      resolveProjectState({ status: "Planning", completionPercentage: 40 }),
    ).toThrow();
  });

  it("rejects switching to Planning while the project has progress", () => {
    const current = {
      status: "In Progress" as const,
      completionPercentage: 40,
    };
    expect(() =>
      resolveProjectState({ status: "Planning" }, current),
    ).toThrow();
  });

  it("allows On Hold at any percentage below 100", () => {
    expect(
      resolveProjectState({ status: "On Hold", completionPercentage: 55 }),
    ).toEqual({
      status: "On Hold",
      completionPercentage: 55,
    });
  });
});

describe("projectInputSchema", () => {
  const valid = {
    title: "Site",
    slug: "site",
    shortDescription: "Short",
    description: "Long",
    imageKey: null,
    completionPercentage: 10,
    status: "In Progress",
    isFeatured: false,
    isPublished: false,
    displayOrder: 0,
  };

  it("accepts valid input", () => {
    expect(projectInputSchema.safeParse(valid).success).toBe(true);
  });

  it("rejects out-of-range or fractional percentages and bad slugs", () => {
    expect(
      projectInputSchema.safeParse({ ...valid, completionPercentage: 101 })
        .success,
    ).toBe(false);
    expect(
      projectInputSchema.safeParse({ ...valid, completionPercentage: 1.5 })
        .success,
    ).toBe(false);
    expect(
      projectInputSchema.safeParse({ ...valid, slug: "Bad Slug" }).success,
    ).toBe(false);
  });
});
