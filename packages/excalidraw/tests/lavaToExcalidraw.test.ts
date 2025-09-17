import { describe, expect, it } from "vitest";

import {
  convertLavaSpecToExcalidrawElements,
  type LavaSpec,
} from "../lava";

import type { ExcalidrawElement } from "@excalidraw/element/types";

describe("convertLavaSpecToExcalidrawElements", () => {
  const getTextElement = (elements: readonly ExcalidrawElement[], text: string) => {
    const element = elements.find(
      (candidate): candidate is ExcalidrawElement & { text: string } =>
        candidate.type === "text" &&
        "text" in candidate &&
        (candidate as any).text === text,
    );
    expect(element, `Expected to find text element with text "${text}"`).toBeDefined();
    return element as ExcalidrawElement & { text: string };
  };

  const getRectByGroupSubstring = (
    elements: readonly ExcalidrawElement[],
    groupSubstring: string,
  ) => {
    const element = elements.find(
      (candidate) =>
        candidate.type === "rectangle" &&
        candidate.groupIds?.some((groupId) => groupId.includes(groupSubstring)),
    );
    expect(element, `Expected rectangle with group id containing "${groupSubstring}"`).toBeDefined();
    return element as ExcalidrawElement;
  };

  const getScreenBezel = (
    elements: readonly ExcalidrawElement[],
    screenSlug: string,
  ) => {
    const element = elements.find(
      (candidate) =>
        candidate.type === "rectangle" &&
        candidate.groupIds?.length === 1 &&
        candidate.groupIds[0].includes(`${screenSlug}-screen-group`),
    );
    expect(element, `Expected bezel for screen "${screenSlug}"`).toBeDefined();
    return element as ExcalidrawElement;
  };

  it("produces a login screen wireframe", () => {
    const spec: LavaSpec = {
      strings: {
        login: {
          screenTitle: "Login",
          emailPlaceholder: "Enter your email",
          passwordPlaceholder: "Enter your password",
          submitButton: "Log In",
        },
      },
      screens: [
        {
          id: "scr-login",
          name: "login.screenTitle",
          components: [
            {
              id: "cmp-login-form",
              type: "form",
              props: {
                fields: [
                  {
                    name: "email",
                    type: "textInput",
                    placeholder: "login.emailPlaceholder",
                  },
                  {
                    name: "password",
                    type: "textInput",
                    placeholder: "login.passwordPlaceholder",
                  },
                ],
                submitLabel: "login.submitButton",
              },
            },
          ],
        },
      ],
    };

    const elements = convertLavaSpecToExcalidrawElements(spec);

    expect(elements.length).toBeGreaterThan(0);
    expect(new Set(elements.map((element) => element.id)).size).toBe(elements.length);
    expect(elements.every((element) => element.isDeleted === false)).toBe(true);

    const title = getTextElement(elements, "Login");
    const emailLabel = getTextElement(elements, "Enter your email");
    const passwordLabel = getTextElement(elements, "Enter your password");
    const buttonLabel = getTextElement(elements, "Log In");
    const bezel = getScreenBezel(elements, "login");

    expect(title.groupIds?.some((id) => id.includes("login-screen-group"))).toBe(true);
    expect(title.y).toBeLessThan(emailLabel.y);
    expect(emailLabel.y).toBeLessThan(passwordLabel.y);
    expect(passwordLabel.y).toBeLessThan(buttonLabel.y);

    expect(bezel.width).toBe(328);
    expect(bezel.height).toBeGreaterThanOrEqual(640);

    const screenRectangles = elements.filter(
      (element): element is ExcalidrawElement & { height: number; width: number } =>
        element.type === "rectangle" &&
        element.groupIds?.some((groupId) => groupId.includes("login-screen-group")),
    );

    const inputRects = screenRectangles.filter((rect) => rect.height === 44);
    const buttonRect = screenRectangles.find((rect) => rect.height === 48);

    expect(inputRects.length).toBeGreaterThanOrEqual(2);
    expect(buttonRect).toBeDefined();
    expect(buttonRect!.width).toBeLessThanOrEqual(280);
    expect(buttonRect!.width).toBeGreaterThan(200);

    inputRects.forEach((rect) => {
      expect(rect.x).toBeGreaterThan(bezel.x);
      expect(rect.x + rect.width).toBeLessThan(bezel.x + bezel.width);
    });
    expect(buttonRect!.y + buttonRect!.height).toBeLessThan(bezel.y + bezel.height);
  });

  it("wraps nested components inside a container", () => {
    const spec: LavaSpec = {
      screens: [
        {
          name: "Dashboard",
          components: [
            {
              type: "view",
              props: {
                title: "Profile",
                items: [
                  { label: "Summary" },
                  { label: "Insights" },
                ],
              },
            },
          ],
        },
      ],
    };

    const elements = convertLavaSpecToExcalidrawElements(spec);

    const containerRect = getRectByGroupSubstring(
      elements,
      "dashboard-0-container-group",
    );
    const summaryLabel = getTextElement(elements, "Summary");

    expect(containerRect.width).toBe(280);
    expect(summaryLabel.x).toBeGreaterThan(containerRect.x);
    expect(summaryLabel.y).toBeGreaterThan(containerRect.y);
  });

  it("stacks multiple screens vertically", () => {
    const spec: LavaSpec = {
      strings: {
        home: { screenTitle: "Home" },
        settings: { screenTitle: "Settings" },
      },
      screens: [
        {
          name: "home.screenTitle",
          components: [{ type: "text", value: "Hero" }],
        },
        {
          name: "settings.screenTitle",
          components: [{ type: "text", value: "Options" }],
        },
      ],
    };

    const elements = convertLavaSpecToExcalidrawElements(spec);

    const homeTitle = getTextElement(elements, "Home");
    const settingsTitle = getTextElement(elements, "Settings");

    expect(settingsTitle.x).toBeGreaterThan(homeTitle.x + 300);
    expect(settingsTitle.y).toBeCloseTo(homeTitle.y, 5);
  });
});
