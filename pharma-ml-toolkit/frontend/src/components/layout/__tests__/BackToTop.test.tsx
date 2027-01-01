/**
 * part25 Phase 11 item 63 — the reusable BackToTop's contract.
 *
 * One lane per clause of the item: binary visibility past the scroll
 * threshold (default 400px, `threshold` prop overrides), a native
 * keyboard-operable button whose aria-label is its name, smooth
 * scrolling that becomes instant under prefers-reduced-motion (the
 * preference is read at click time, so the stub is honored per click),
 * the threshold prop, and full window-listener cleanup on unmount.
 * jsdom has no layout engine: `window.scrollY` is redefined as plain
 * data for every step and scroll events are dispatched by hand.
 */
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { BackToTop } from "@/components/layout/BackToTop";

/** jsdom has no layout — scrollY must be redefined as plain data. */
function setScrollY(value: number) {
  Object.defineProperty(window, "scrollY", {
    configurable: true,
    writable: true,
    value,
  });
}

/**
 * Stub matchMedia the way the click-time read consumes it (jsdom ships
 * no matchMedia of its own; the setup file's unstubAllGlobals restores
 * the global after each test).
 */
function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

/** Spy on window.scrollTo (jsdom's own is a not-implemented stub). */
function stubScrollTo() {
  const scrollToSpy = vi.fn();
  vi.stubGlobal("scrollTo", scrollToSpy);
  return scrollToSpy;
}

describe("BackToTop (part25 Phase 11 item 63)", () => {
  beforeEach(() => {
    // every test starts at the document top, whatever an earlier test left
    setScrollY(0);
  });

  it("is not rendered at the document top (scrollY 0, below the default threshold)", () => {
    render(<BackToTop />);
    expect(
      screen.queryByRole("button", { name: "Back to top" }),
    ).not.toBeInTheDocument();
  });

  it("appears once the document scrolls past the threshold (default 400px)", () => {
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
  });

  it("mounts visible when the page was already scrolled (scroll restoration)", () => {
    setScrollY(600);
    render(<BackToTop />);
    expect(
      screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
  });

  it("disappears again when the user scrolls back below the threshold", () => {
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
    setScrollY(120);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.queryByRole("button", { name: "Back to top" }),
    ).not.toBeInTheDocument();
  });

  it("re-checks the position on viewport resize (no scroll event at all)", () => {
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("resize"));
    });
    expect(
      screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
  });

  it("carries the aria-label and scrolls smoothly on click (no reduced-motion preference)", () => {
    stubMatchMedia(false);
    const scrollToSpy = stubScrollTo();
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    const button = screen.getByRole("button", { name: "Back to top" });
    expect(button).toHaveAttribute("aria-label", "Back to top");
    fireEvent.click(button);
    expect(scrollToSpy).toHaveBeenCalledTimes(1);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
  });

  it("scrolls instantly when the user prefers reduced motion (read at click time)", () => {
    stubMatchMedia(true);
    const scrollToSpy = stubScrollTo();
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    fireEvent.click(screen.getByRole("button", { name: "Back to top" }));
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "auto" });
  });

  it("is fully keyboard operable: Tab focuses it, Enter activates the scroll, focus stays", async () => {
    stubMatchMedia(false);
    const scrollToSpy = stubScrollTo();
    render(<BackToTop />);
    setScrollY(500);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    const user = userEvent.setup();
    await user.tab();
    const button = screen.getByRole("button", { name: "Back to top" });
    expect(button).toHaveFocus();
    await user.keyboard("[Enter]");
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: "smooth" });
    // the documented no-op: focus stays on the button after activation
    expect(button).toHaveFocus();
  });

  it("honors the threshold prop override", () => {
    render(<BackToTop threshold={100} />);
    setScrollY(50);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.queryByRole("button", { name: "Back to top" }),
    ).not.toBeInTheDocument();
    setScrollY(150);
    act(() => {
      window.dispatchEvent(new Event("scroll"));
    });
    expect(
      screen.getByRole("button", { name: "Back to top" }),
    ).toBeInTheDocument();
  });

  it("removes its window listeners on unmount", () => {
    const removeSpy = vi.spyOn(window, "removeEventListener");
    const { unmount } = render(<BackToTop />);
    unmount();
    expect(removeSpy).toHaveBeenCalledWith("scroll", expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith("resize", expect.any(Function));
    removeSpy.mockRestore();
  });
});
