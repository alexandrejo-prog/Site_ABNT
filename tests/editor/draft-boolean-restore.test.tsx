// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("file-saver", () => ({ saveAs: vi.fn() }));
vi.mock("../../src/document-template", () => ({
  templateForWorkType: vi.fn(() => ({
    id: "mock-template",
    generate: vi.fn(async () => new Blob(["docx"], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })),
  })),
}));

import App from "../../src/App";

const INDEX_KEY = "site-abnt:drafts-index:v1";
const DRAFT_KEY = "site-abnt:draft:v3";

function createStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
    removeItem: (key: string) => { map.delete(key); },
    clear: () => { map.clear(); },
    get length() { return map.size; },
    key: (index: number) => Array.from(map.keys())[index] ?? null,
  } as unknown as Storage;
}

function seedDraft(storage: Storage, name: string, fields: Record<string, unknown>): void {
  const now = new Date().toISOString();
  storage.setItem(
    INDEX_KEY,
    JSON.stringify([
      {
        id: "draft-boolean",
        name,
        payload: {
          fields,
          editorText: "",
          workType: "dissertacao",
          updatedAt: now,
        },
        updatedAt: now,
      },
    ]),
  );
}

describe("A-04: restauração de rascunho preserva booleanos válidos", () => {
  let storage: Storage;
  let originalLocalStorage: Storage;

  beforeEach(() => {
    storage = createStorage();
    originalLocalStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, "localStorage", { value: storage, writable: true, configurable: true });
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    Object.defineProperty(globalThis, "localStorage", { value: originalLocalStorage, writable: true, configurable: true });
  });

  it("restaura articleBasedFormat: true ao carregar rascunho nomeado", () => {
    seedDraft(storage, "Booleano", { title: "Rascunho booleano", articleBasedFormat: true, approvalMembers: ["Membro A"] });

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /^Rascunhos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Trocar para o rascunho Booleano" }));

    expect(screen.getByLabelText("Título")).toHaveValue("Rascunho booleano");
    expect(screen.getByLabelText("Tipo de trabalho")).toHaveValue("dissertacao");
    expect(screen.getByLabelText("Dissertação por artigos")).toBeChecked();
  });

  it("autosave grava articleBasedFormat: true e false como booleanos", () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    render(<App />);

    fireEvent.change(screen.getByLabelText("Tipo de trabalho"), { target: { value: "dissertacao" } });
    const checkbox = screen.getByLabelText("Dissertação por artigos");
    expect(checkbox).not.toBeChecked();

    fireEvent.click(checkbox);
    act(() => { vi.advanceTimersByTime(850); });
    const savedTrue = JSON.parse(storage.getItem(DRAFT_KEY)!);
    expect(savedTrue.fields.articleBasedFormat).toBe(true);
    expect(typeof savedTrue.fields.articleBasedFormat).toBe("boolean");

    fireEvent.click(checkbox);
    act(() => { vi.advanceTimersByTime(850); });
    const savedFalse = JSON.parse(storage.getItem(DRAFT_KEY)!);
    expect(savedFalse.fields.articleBasedFormat).toBe(false);
    expect(typeof savedFalse.fields.articleBasedFormat).toBe("boolean");
  });

  it("restaura articleBasedFormat booleano do autosave ativo e rejeita valor inválido", () => {
    storage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        fields: {
          title: "Rascunho ativo",
          workType: "dissertacao",
          articleBasedFormat: true,
          approvalMembers: ["Membro A"],
          subtitle: 123,
        },
        editorText: "Texto ativo.",
        updatedAt: new Date().toISOString(),
      }),
    );

    const first = render(<App />);
    expect(screen.getByLabelText("Título")).toHaveValue("Rascunho ativo");
    expect(screen.getByLabelText("Dissertação por artigos")).toBeChecked();
    expect(screen.getByLabelText("Subtítulo")).toHaveValue("");
    first.unmount();

    storage.setItem(
      DRAFT_KEY,
      JSON.stringify({
        fields: { title: "Inválido", workType: "dissertacao", articleBasedFormat: "true" },
        editorText: "Texto.",
        updatedAt: new Date().toISOString(),
      }),
    );

    render(<App />);
    expect(screen.getByLabelText("Título")).toHaveValue("Inválido");
    expect(screen.getByLabelText("Dissertação por artigos")).not.toBeChecked();
  });

  it("ignora tipos inválidos fora do schema sem aceitar booleano como string", () => {
    seedDraft(storage, "Corrompido", {
      title: "Título válido",
      articleBasedFormat: "true",
      subtitle: 123,
      approvalMembers: ["Membro A", 7],
    });

    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /^Rascunhos/ }));
    fireEvent.click(screen.getByRole("button", { name: "Trocar para o rascunho Corrompido" }));

    expect(screen.getByLabelText("Título")).toHaveValue("Título válido");
    expect(screen.getByLabelText("Dissertação por artigos")).not.toBeChecked();
    expect(screen.getByLabelText("Subtítulo")).toHaveValue("");
  });
});
