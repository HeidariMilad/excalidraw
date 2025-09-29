import { TEXT_ALIGN, VERTICAL_ALIGN } from "@excalidraw/common";
import { pointFrom } from "@excalidraw/math";
import {
  newElement,
  newLinearElement,
  newTextElement,
  type ElementConstructorOpts,
} from "@excalidraw/element";
import type {
  ExcalidrawElement,
  ExcalidrawGenericElement,
  ExcalidrawLinearElement,
  ExcalidrawTextElement,
  NonDeleted,
} from "@excalidraw/element/types";

const SCREEN_START_X = 100;
const SCREEN_START_Y = 100;
const SCREEN_HORIZONTAL_GAP = 50;
const SCREEN_TITLE_FONT_SIZE = 24;
const COMPONENT_WIDTH = 280;
const COMPONENT_SPACING = 20;
const COMPONENT_FONT_SIZE = 18;
const LABEL_SPACING = 8;
const SCREEN_BEZEL_PADDING = 24;
const SCREEN_BEZEL_MIN_HEIGHT = 640;
const SCREEN_BEZEL_STROKE_WIDTH = 2;
const SCREEN_BEZEL_ROUGHNESS = 2;
const CONTAINER_PADDING = 16;
const MIN_CONTAINER_HEIGHT = 120;
const INPUT_HEIGHT = 44;
const BUTTON_HEIGHT = 48;
const IMAGE_HEIGHT = 180;
const NAVBAR_HEIGHT = 60;
const LIST_ITEM_HEIGHT = 48;
const LIST_ITEM_SPACING = 8;
const RECT_STROKE_COLOR = "#000000";
const RECT_BACKGROUND_COLOR = "#ffffff";
const ELEMENT_ROUGHNESS = 2;
const ELEMENT_STROKE_WIDTH = 1;
const ELEMENT_FILL_STYLE = "hachure" as const;

const slugify = (value: string): string => {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 60) || "item";
};

export type LavaComponent = {
  id?: string;
  type: string;
  label?: string;
  value?: string;
  text?: string;
  name?: string;
  props?: Record<string, any>;
  components?: LavaComponent[];
  children?: LavaComponent[];
  items?: Array<string | { label?: string; text?: string }>;
  height?: number;
  width?: number;
};

export type LavaScreen = {
  name?: string;
  id?: string;
  components?: LavaComponent[];
};

export type LavaSpec = {
  screens?: LavaScreen[];
  strings?: Record<string, any>;
};

interface LayoutContext {
  x: number;
  y: number;
  width: number;
  screenIndex: number;
  screenSlug: string;
  path: string;
  groupIds: readonly string[];
  target: NonDeleted<ExcalidrawElement>[];
}

interface TextOptions {
  text: string;
  x: number;
  y: number;
  fontSize?: number;
  textAlign?: ExcalidrawTextElement["textAlign"];
  verticalAlign?: ExcalidrawTextElement["verticalAlign"];
  groupIds?: readonly string[];
  target?: NonDeleted<ExcalidrawElement>[];
}

interface RectangleOptions {
  x: number;
  y: number;
  width: number;
  height: number;
  groupIds?: readonly string[];
  target?: NonDeleted<ExcalidrawElement>[];
  custom?: Partial<ElementConstructorOpts>;
}

interface LineOptions {
  x: number;
  y: number;
  points: Array<[number, number]>;
  width?: number;
  height?: number;
  groupIds?: readonly string[];
  target?: NonDeleted<ExcalidrawElement>[];
}

class LavaToExcalidrawConverter {
  private elements: NonDeleted<ExcalidrawElement>[] = [];
  private groupCounter = 0;
  private strings: Record<string, any> = {};

  convert(spec: LavaSpec): NonDeleted<ExcalidrawElement>[] {
    this.elements = [];
    this.groupCounter = 0;
    this.strings = spec.strings ?? {};
    const screens = spec.screens ?? [];
    if (!screens.length) {
      return [];
    }

    let cursorY = SCREEN_START_Y;
    let cursorX = SCREEN_START_X;

    screens.forEach((screen, index) => {
      const screenName = this.resolveText(screen.name) || `Screen ${index + 1}`;
      const screenSlug = slugify(screenName);
      const screenGroupId = this.nextGroupId(`${screenSlug}-screen`);

      const title = this.createText({
        text: screenName,
        x: cursorX,
        y: cursorY,
        fontSize: SCREEN_TITLE_FONT_SIZE,
        groupIds: [screenGroupId],
        target: this.elements,
      });

      const titleBottom = title.y + title.height;
      const bezelTop = titleBottom + COMPONENT_SPACING;
      const contentStartY = bezelTop + SCREEN_BEZEL_PADDING;
      const screenElementStartIndex = this.elements.length;

      const context: LayoutContext = {
        x: cursorX + SCREEN_BEZEL_PADDING,
        y: contentStartY,
        width: COMPONENT_WIDTH,
        screenIndex: index,
        screenSlug,
        path: screenSlug,
        groupIds: [screenGroupId],
        target: this.elements,
      };

      const bottom = this.layoutComponents(screen.components ?? [], context);

      const innerBottom = Math.max(bottom, contentStartY);
      const bezelBottom = innerBottom + SCREEN_BEZEL_PADDING;
      const bezelHeight = Math.max(
        SCREEN_BEZEL_MIN_HEIGHT,
        bezelBottom - bezelTop,
      );

      const bezelElements: NonDeleted<ExcalidrawElement>[] = [];
      const bezelRect = this.createRectangle({
        x: cursorX,
        y: bezelTop,
        width: COMPONENT_WIDTH + SCREEN_BEZEL_PADDING * 2,
        height: bezelHeight,
        groupIds: [screenGroupId],
        target: bezelElements,
        custom: {
          roughness: SCREEN_BEZEL_ROUGHNESS,
          strokeWidth: SCREEN_BEZEL_STROKE_WIDTH,
        },
      });

      this.elements.splice(screenElementStartIndex, 0, bezelRect);

      const bezelWidth = COMPONENT_WIDTH + SCREEN_BEZEL_PADDING * 2;
      cursorX = cursorX + bezelWidth + SCREEN_HORIZONTAL_GAP;
    });

    return this.elements;
  }

  private layoutComponents(
    components: LavaComponent[],
    ctx: LayoutContext,
  ): number {
    if (!components.length) {
      return ctx.y;
    }

    let cursorY = ctx.y;

    components.forEach((component, index) => {
      const path = `${ctx.path}-${index}`;
      cursorY = this.renderComponent(component, {
        ...ctx,
        y: cursorY,
        path,
      });

      if (index < components.length - 1) {
        cursorY += COMPONENT_SPACING;
      }
    });

    return cursorY;
  }

  private renderComponent(
    component: LavaComponent,
    ctx: LayoutContext,
  ): number {
    const type = component.type?.toLowerCase?.() ?? "";
    switch (type) {
      case "text":
        return this.renderText(component, ctx);
      case "input":
        return this.renderInput(component, ctx);
      case "textinput":
      case "numberinput":
      case "datepicker":
      case "dropdown":
      case "select":
      case "textarea":
        return this.renderInput(component, ctx);
      case "button":
        return this.renderButton(component, ctx);
      case "image":
        return this.renderImage(component, ctx);
      case "card":
      case "container":
        return this.renderContainer(component, ctx);
      case "list":
        return this.renderList(component, ctx);
      case "navbar":
        return this.renderNavbar(component, ctx);
      case "form":
        return this.renderForm(component, ctx);
      case "view":
        return this.renderView(component, ctx);
      case "chart":
        return this.renderChart(component, ctx);
      default:
        return this.renderFallback(component, ctx);
    }
  }

  private renderText(component: LavaComponent, ctx: LayoutContext): number {
    const text =
      this.resolveText(component.text) ||
      this.resolveText(component.value) ||
      this.resolveText(component.props?.text) ||
      this.getLabel(component, "Text");
    const element = this.createText({
      text,
      x: ctx.x,
      y: ctx.y,
      fontSize: COMPONENT_FONT_SIZE,
      groupIds: ctx.groupIds,
      target: ctx.target,
    });
    return element.y + element.height;
  }

  private renderInput(component: LavaComponent, ctx: LayoutContext): number {
    const placeholder = this.resolveText(component.props?.placeholder);
    const label =
      this.getLabel(component, "Field") ||
      placeholder ||
      this.resolveText(component.props?.name) ||
      "Field";
    const groupId = this.nextGroupId(`${ctx.path}-input`);
    const groupIds = [...ctx.groupIds, groupId];

    const labelElement = this.createText({
      text: label,
      x: ctx.x,
      y: ctx.y,
      fontSize: COMPONENT_FONT_SIZE,
      groupIds,
      target: ctx.target,
    });

    const fieldY = labelElement.y + labelElement.height + LABEL_SPACING;
    const rect = this.createRectangle({
      x: ctx.x,
      y: fieldY,
      width: ctx.width,
      height: INPUT_HEIGHT,
      groupIds,
      target: ctx.target,
    });

    return rect.y + rect.height;
  }

  private renderButton(component: LavaComponent, ctx: LayoutContext): number {
    const label = this.getLabel(component, "Button");
    const groupId = this.nextGroupId(`${ctx.path}-button`);
    const groupIds = [...ctx.groupIds, groupId];

    const rect = this.createRectangle({
      x: ctx.x,
      y: ctx.y,
      width: ctx.width,
      height: BUTTON_HEIGHT,
      groupIds,
      target: ctx.target,
    });

    this.createText({
      text: label,
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      fontSize: COMPONENT_FONT_SIZE,
      textAlign: TEXT_ALIGN.CENTER,
      verticalAlign: VERTICAL_ALIGN.MIDDLE,
      groupIds,
      target: ctx.target,
    });

    return rect.y + rect.height;
  }

  private renderImage(component: LavaComponent, ctx: LayoutContext): number {
    const height = component.height ?? IMAGE_HEIGHT;
    const groupId = this.nextGroupId(`${ctx.path}-image`);
    const groupIds = [...ctx.groupIds, groupId];

    const rect = this.createRectangle({
      x: ctx.x,
      y: ctx.y,
      width: ctx.width,
      height,
      groupIds,
      target: ctx.target,
    });

    this.createLine({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      points: [
        [0, 0],
        [rect.width, rect.height],
      ],
      groupIds,
      target: ctx.target,
    });

    this.createLine({
      x: rect.x + rect.width,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      points: [
        [0, 0],
        [-rect.width, rect.height],
      ],
      groupIds,
      target: ctx.target,
    });

    return rect.y + rect.height;
  }

  private renderForm(component: LavaComponent, ctx: LayoutContext): number {
    const fields = Array.isArray(component.props?.fields)
      ? (component.props?.fields as Record<string, any>[])
      : [];

    const fieldComponents: LavaComponent[] = fields.map(
      (field, index) => {
        const fieldType = (field.type as string | undefined)?.toLowerCase?.();
        const label =
          this.resolveText(field.label) ||
          this.resolveText(field.placeholder) ||
          this.resolveText(field.name) ||
          `Field ${index + 1}`;

        if (
          fieldType === "textinput" ||
          fieldType === "numberinput" ||
          fieldType === "datepicker" ||
          fieldType === "dropdown" ||
          fieldType === "select" ||
          fieldType === "textarea"
        ) {
          return {
            type: "input",
            label,
          };
        }

        return {
          type: "text",
          value: label,
        };
      },
    );

    const submitLabel = this.resolveText(component.props?.submitLabel);
    if (submitLabel) {
      fieldComponents.push({ type: "button", label: submitLabel });
    }

    const containerLabel =
      this.resolveText(component.props?.title) ||
      this.resolveText(component.label) ||
      this.resolveText(component.name) ||
      "Form";

    const containerComponent: LavaComponent = {
      type: "container",
      label: containerLabel,
      components: fieldComponents,
    };

    return this.renderContainer(containerComponent, ctx);
  }

  private renderView(component: LavaComponent, ctx: LayoutContext): number {
    const items = Array.isArray(component.props?.items)
      ? (component.props?.items as any[])
      : [];

    const childComponents: LavaComponent[] = items.map((item, index) => ({
      type: "text",
      value:
        this.resolveText(item?.label) ||
        this.resolveText(item?.value) ||
        this.resolveText(item) ||
        `Item ${index + 1}`,
    }));

    if (!childComponents.length) {
      childComponents.push({
        type: "text",
        value: this.getLabel(component, "View content"),
      });
    }

    const label =
      this.resolveText(component.props?.title) ||
      this.resolveText(component.label) ||
      this.resolveText(component.name) ||
      "Section";

    const containerComponent: LavaComponent = {
      type: "container",
      label,
      components: childComponents,
    };

    return this.renderContainer(containerComponent, ctx);
  }

  private renderChart(component: LavaComponent, ctx: LayoutContext): number {
    const label = this.getLabel(component, "Chart");
    const groupId = this.nextGroupId(`${ctx.path}-chart`);
    const groupIds = [...ctx.groupIds, groupId];

    let cursorY = ctx.y;

    if (label) {
      const labelElement = this.createText({
        text: label,
        x: ctx.x,
        y: cursorY,
        fontSize: COMPONENT_FONT_SIZE,
        groupIds,
        target: ctx.target,
      });
      cursorY = labelElement.y + labelElement.height + LABEL_SPACING;
    }

    const chartHeight = component.height ?? IMAGE_HEIGHT;
    const chartRect = this.createRectangle({
      x: ctx.x,
      y: cursorY,
      width: ctx.width,
      height: chartHeight,
      groupIds,
      target: ctx.target,
    });

    const insetPadding = 16;
    const barCount = 3;
    const availableWidth = chartRect.width - insetPadding * 2;
    const barWidth = availableWidth / (barCount * 1.5);

    for (let i = 0; i < barCount; i++) {
      const barHeight = chartHeight * (0.3 + 0.2 * i);
      this.createRectangle({
        x: chartRect.x + insetPadding + i * barWidth * 1.5,
        y: chartRect.y + chartHeight - barHeight - insetPadding,
        width: barWidth,
        height: barHeight,
        groupIds,
        target: ctx.target,
        custom: {
          strokeWidth: ELEMENT_STROKE_WIDTH,
          roughness: ELEMENT_ROUGHNESS,
        },
      });
    }

    return chartRect.y + chartRect.height;
  }

  private renderContainer(component: LavaComponent, ctx: LayoutContext): number {
    const children = component.components ?? component.children ?? [];
    const groupId = this.nextGroupId(`${ctx.path}-container`);
    const groupIds = [...ctx.groupIds, groupId];
    const startY = ctx.y;

    const innerElements: NonDeleted<ExcalidrawElement>[] = [];

    let contentY = startY + CONTAINER_PADDING;
    let labelBottom = contentY;

    const containerLabel =
      this.resolveText(component.label) || this.resolveText(component.name);

    if (containerLabel) {
      const labelElement = this.createText({
        text: containerLabel,
        x: ctx.x + CONTAINER_PADDING,
        y: contentY,
        fontSize: COMPONENT_FONT_SIZE,
        groupIds,
        target: innerElements,
    });
      labelBottom = labelElement.y + labelElement.height;
      contentY = labelBottom + LABEL_SPACING;
    }

    const innerContext: LayoutContext = {
      ...ctx,
      x: ctx.x + CONTAINER_PADDING,
      y: contentY,
      width: Math.max(ctx.width - CONTAINER_PADDING * 2, 1),
      groupIds,
      path: `${ctx.path}-child`,
      target: innerElements,
    };

    const childrenBottom = this.layoutComponents(children, innerContext);
    const effectiveBottom = Math.max(childrenBottom, labelBottom, contentY);
    const height = Math.max(
      component.height ?? MIN_CONTAINER_HEIGHT,
      effectiveBottom - startY + CONTAINER_PADDING,
    );

    const containerRect = this.createRectangle({
      x: ctx.x,
      y: startY,
      width: ctx.width,
      height,
      groupIds,
      target: ctx.target,
    });

    ctx.target.push(...innerElements);

    return containerRect.y + containerRect.height;
  }

  private renderList(component: LavaComponent, ctx: LayoutContext): number {
    const rawItems: any[] = Array.isArray(component.items) && component.items.length
      ? component.items
      : Array.isArray(component.props?.items)
      ? (component.props!.items as any[])
      : ["Item 1", "Item 2", "Item 3"];

    const items = rawItems.map((item: any, index: number) => {
      if (typeof item === "string") {
        return { label: this.resolveText(item) || `Item ${index + 1}` };
      }
      return {
        label:
          this.resolveText(item?.label) ||
          this.resolveText(item?.text) ||
          `Item ${index + 1}`,
      };
    });

    const groupId = this.nextGroupId(`${ctx.path}-list`);
    const groupIds = [...ctx.groupIds, groupId];

    let cursorY = ctx.y;

    const listLabel =
      this.resolveText(component.props?.title) ||
      this.resolveText(component.props?.label) ||
      this.resolveText(component.label);

    if (listLabel) {
      const labelElement = this.createText({
        text: listLabel,
        x: ctx.x,
        y: cursorY,
        fontSize: COMPONENT_FONT_SIZE,
        groupIds,
        target: ctx.target,
      });
      cursorY = labelElement.y + labelElement.height + LABEL_SPACING;
    }

    items.forEach((item, index) => {
      const rect = this.createRectangle({
        x: ctx.x,
        y: cursorY,
        width: ctx.width,
        height: component.height ?? LIST_ITEM_HEIGHT,
        groupIds,
        target: ctx.target,
      });

      this.createText({
        text: item.label,
        x: rect.x + CONTAINER_PADDING,
        y: rect.y + rect.height / 2,
        fontSize: COMPONENT_FONT_SIZE,
        textAlign: TEXT_ALIGN.LEFT,
        verticalAlign: VERTICAL_ALIGN.MIDDLE,
        groupIds,
        target: ctx.target,
      });

      cursorY = rect.y + rect.height + LIST_ITEM_SPACING;
    });

    return cursorY - LIST_ITEM_SPACING;
  }

  private renderNavbar(component: LavaComponent, ctx: LayoutContext): number {
    const label = this.getLabel(component, component.name || "Navigation");
    const groupId = this.nextGroupId(`${ctx.path}-navbar`);
    const groupIds = [...ctx.groupIds, groupId];

    const rect = this.createRectangle({
      x: ctx.x,
      y: ctx.y,
      width: ctx.width,
      height: component.height ?? NAVBAR_HEIGHT,
      groupIds,
      target: ctx.target,
    });

    this.createText({
      text: label,
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      fontSize: COMPONENT_FONT_SIZE,
      textAlign: TEXT_ALIGN.CENTER,
      verticalAlign: VERTICAL_ALIGN.MIDDLE,
      groupIds,
      target: ctx.target,
    });

    return rect.y + rect.height;
  }

  private renderFallback(component: LavaComponent, ctx: LayoutContext): number {
    const label = this.getLabel(component, component.type || "Component");
    const rect = this.createRectangle({
      x: ctx.x,
      y: ctx.y,
      width: ctx.width,
      height: component.height ?? BUTTON_HEIGHT,
      groupIds: ctx.groupIds,
      target: ctx.target,
    });

    this.createText({
      text: label,
      x: rect.x + CONTAINER_PADDING,
      y: rect.y + CONTAINER_PADDING,
      fontSize: COMPONENT_FONT_SIZE,
      groupIds: ctx.groupIds,
      target: ctx.target,
    });

    return rect.y + rect.height;
  }

  private getLabel(component: LavaComponent, fallback: string): string {
    const candidates = [
      component.label,
      component.text,
      component.value,
      component.name,
      component.props?.label,
      component.props?.title,
      component.props?.placeholder,
      component.props?.submitLabel,
    ];

    for (const candidate of candidates) {
      const resolved = this.resolveText(candidate);
      if (resolved) {
        return resolved;
      }
    }

    return fallback;
  }

  private createText(options: TextOptions): NonDeleted<ExcalidrawTextElement> {
    const {
      text,
      x,
      y,
      fontSize = COMPONENT_FONT_SIZE,
      textAlign = TEXT_ALIGN.LEFT,
      verticalAlign = VERTICAL_ALIGN.TOP,
      groupIds = [],
      target,
    } = options;

    const element = newTextElement({
      text,
      x,
      y,
      fontSize,
      textAlign,
      verticalAlign,
      groupIds: [...groupIds],
    });

    (target ?? this.elements).push(element as NonDeleted<ExcalidrawElement>);
    return element;
  }

  private createRectangle(
    options: RectangleOptions,
  ): NonDeleted<ExcalidrawGenericElement> {
    const { x, y, width, height, groupIds = [], target, custom } = options;

    const element = newElement({
      type: "rectangle",
      x,
      y,
      width,
      height,
      strokeColor: RECT_STROKE_COLOR,
      backgroundColor: RECT_BACKGROUND_COLOR,
      fillStyle: ELEMENT_FILL_STYLE,
      strokeWidth: ELEMENT_STROKE_WIDTH,
      roughness: ELEMENT_ROUGHNESS,
      groupIds: [...groupIds],
      ...custom,
    });

    (target ?? this.elements).push(element as NonDeleted<ExcalidrawElement>);
    return element;
  }

  private createLine(options: LineOptions): NonDeleted<ExcalidrawLinearElement> {
    const { x, y, points, width = 0, height = 0, groupIds = [], target } = options;

    const excalidrawPoints = points.map(([px, py]) => pointFrom(px, py)) as ExcalidrawLinearElement["points"];

    const element = newLinearElement({
      type: "line",
      x,
      y,
      width,
      height,
      points: excalidrawPoints,
      strokeColor: RECT_STROKE_COLOR,
      strokeWidth: ELEMENT_STROKE_WIDTH,
      roughness: ELEMENT_ROUGHNESS,
      groupIds: [...groupIds],
    });

    (target ?? this.elements).push(element as NonDeleted<ExcalidrawElement>);
    return element;
  }

  private nextGroupId(prefix: string): string {
    const hint = slugify(prefix);
    this.groupCounter += 1;
    return `${hint || "group"}-group-${this.groupCounter}`;
  }

  private resolveText(value: unknown): string {
    if (value === null || value === undefined) {
      return "";
    }

    if (typeof value !== "string") {
      return String(value);
    }

    const trimmed = value.trim();
    if (!trimmed) {
      return "";
    }

    const pathSegments = trimmed.split(".");
    let current: any = this.strings;
    for (const segment of pathSegments) {
      if (current && typeof current === "object" && segment in current) {
        current = current[segment];
      } else {
        return trimmed;
      }
    }

    return typeof current === "string" ? current : trimmed;
  }
}

export const convertLavaSpecToExcalidrawElements = (
  spec: LavaSpec,
): NonDeleted<ExcalidrawElement>[] => {
  const converter = new LavaToExcalidrawConverter();
  return converter.convert(spec);
};
