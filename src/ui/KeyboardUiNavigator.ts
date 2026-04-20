import Phaser from "phaser";

export interface UiNavigationMetadata {
  key?: string;
  row?: number;
  column?: number;
}

export interface UiNavigationSnapshot extends UiNavigationMetadata {
  index?: number;
}

export interface UiNavigationState {
  focused: boolean;
  hovered: boolean;
  enabled: boolean;
}

export type UiNavigationStyler<T extends Phaser.GameObjects.GameObject> = (
  target: T,
  state: UiNavigationState,
) => void;

export interface UiNavigationItem<T extends Phaser.GameObjects.GameObject = Phaser.GameObjects.GameObject> {
  target: T;
  onActivate: () => void;
  metadata?: UiNavigationMetadata;
  enabled?: boolean;
  applyStyle?: UiNavigationStyler<T>;
}

export interface UiNavigationOptions {
  autoFocus?: boolean;
  allowWrap?: boolean;
  allowSpaceActivation?: boolean;
  allowHorizontalNavigation?: boolean;
}

export interface UiNavigationRestoreOptions {
  fallbackKey?: string;
}

export interface TextFocusPalette {
  defaultBackground: string;
  focusedBackground: string;
  hoverBackground?: string;
  focusedHoverBackground?: string;
  defaultColor?: string;
  focusedColor?: string;
  hoverColor?: string;
  focusedHoverColor?: string;
}

type Direction = "up" | "down" | "left" | "right";

interface RegisteredUiNavigationItem {
  target: Phaser.GameObjects.GameObject;
  onActivate: () => void;
  metadata: UiNavigationMetadata;
  enabled: boolean;
  hovered: boolean;
  applyStyle?: (state: UiNavigationState) => void;
  onPointerOver: () => void;
  onPointerOut: () => void;
  onPointerDown: () => void;
  onDestroy: () => void;
}

export function createTextFocusStyler(palette: TextFocusPalette): UiNavigationStyler<Phaser.GameObjects.Text> {
  return (target, state) => {
    const backgroundColor = state.focused
      ? state.hovered
        ? palette.focusedHoverBackground ?? palette.focusedBackground
        : palette.focusedBackground
      : state.hovered
        ? palette.hoverBackground ?? palette.defaultBackground
        : palette.defaultBackground;

    const color = state.focused
      ? state.hovered
        ? palette.focusedHoverColor ?? palette.focusedColor ?? palette.defaultColor
        : palette.focusedColor ?? palette.defaultColor
      : state.hovered
        ? palette.hoverColor ?? palette.defaultColor
        : palette.defaultColor;

    target.setStyle({
      backgroundColor,
      ...(color ? { color } : {}),
    });
  };
}

export class KeyboardUiNavigator {
  private readonly keyboard: Phaser.Input.Keyboard.KeyboardPlugin | undefined;
  private readonly options: Required<UiNavigationOptions>;
  private readonly onKeyDown = (event: KeyboardEvent) => this.handleKeyDown(event);
  private readonly onShutdown = () => this.destroy();
  private entries: RegisteredUiNavigationItem[] = [];
  private focusedIndex = -1;
  private lastSnapshot: UiNavigationSnapshot | null = null;
  private destroyed = false;

  constructor(
    private readonly scene: Phaser.Scene,
    options: UiNavigationOptions = {},
  ) {
    this.keyboard = scene.input.keyboard ?? undefined;
    this.options = {
      autoFocus: options.autoFocus ?? false,
      allowWrap: options.allowWrap ?? false,
      allowSpaceActivation: options.allowSpaceActivation ?? false,
      allowHorizontalNavigation: options.allowHorizontalNavigation ?? true,
    };

    this.keyboard?.on("keydown", this.onKeyDown);
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
  }

  register<T extends Phaser.GameObjects.GameObject>(item: UiNavigationItem<T>): T {
    const applyStyle = item.applyStyle;
    const entry: RegisteredUiNavigationItem = {
      target: item.target,
      onActivate: item.onActivate,
      metadata: { ...item.metadata },
      enabled: item.enabled ?? true,
      hovered: false,
      applyStyle: applyStyle ? (state) => applyStyle(item.target, state) : undefined,
      onPointerOver: () => {
        entry.hovered = true;
        if (entry.enabled) {
          const index = this.entries.indexOf(entry);
          if (index >= 0) {
            this.focus(index);
            return;
          }
        }
        this.applyStyle(entry);
      },
      onPointerOut: () => {
        entry.hovered = false;
        this.applyStyle(entry);
      },
      onPointerDown: () => {
        if (!entry.enabled) {
          return;
        }
        const index = this.entries.indexOf(entry);
        if (index >= 0) {
          this.focus(index);
        }
        item.onActivate();
      },
      onDestroy: () => {
        this.unregister(entry);
      },
    };

    this.entries.push(entry);
    item.target.on("pointerover", entry.onPointerOver);
    item.target.on("pointerout", entry.onPointerOut);
    item.target.on("pointerdown", entry.onPointerDown);
    item.target.once("destroy", entry.onDestroy);
    this.applyStyle(entry);

    if (this.options.autoFocus && this.focusedIndex < 0 && entry.enabled) {
      this.focus(this.entries.length - 1);
    }

    return item.target;
  }

  clear(preserveFocus = true) {
    if (preserveFocus) {
      this.captureFocus();
    }

    this.entries.forEach((entry) => this.detachEntry(entry));
    this.entries = [];
    this.focusedIndex = -1;
  }

  focusFirst() {
    return this.focus(this.findLinearIndex(0, 1));
  }

  focusLast() {
    return this.focus(this.findLinearIndex(this.entries.length - 1, -1));
  }

  focusByKey(key: string) {
    return this.focus(this.entries.findIndex((entry) => entry.enabled && entry.metadata.key === key));
  }

  focus(index: number) {
    if (index < 0 || index >= this.entries.length) {
      return false;
    }

    const next = this.entries[index];
    if (!next?.enabled) {
      return false;
    }

    const previous = this.entries[this.focusedIndex];
    this.focusedIndex = index;

    if (previous && previous !== next) {
      this.applyStyle(previous);
    }

    this.applyStyle(next);
    this.lastSnapshot = this.makeSnapshot(next, index);
    return true;
  }

  move(direction: Direction) {
    const index = this.findNeighbor(direction);
    if (index < 0) {
      return false;
    }
    return this.focus(index);
  }

  activateFocused() {
    const entry = this.entries[this.focusedIndex];
    if (!entry?.enabled) {
      return false;
    }
    entry.onActivate();
    return true;
  }

  captureFocus(): UiNavigationSnapshot | null {
    const entry = this.entries[this.focusedIndex];
    if (entry) {
      this.lastSnapshot = this.makeSnapshot(entry, this.focusedIndex);
    }
    return this.lastSnapshot ? { ...this.lastSnapshot } : null;
  }

  restoreFocus(
    snapshot: UiNavigationSnapshot | null = this.lastSnapshot,
    options: UiNavigationRestoreOptions = {},
  ) {
    if (this.entries.length === 0) {
      return false;
    }

    const index = snapshot ? this.findIndexForSnapshot(snapshot, options) : -1;
    return this.focus(index >= 0 ? index : this.findLinearIndex(0, 1));
  }

  destroy() {
    if (this.destroyed) {
      return;
    }

    this.destroyed = true;
    this.clear(false);
    this.keyboard?.off("keydown", this.onKeyDown);
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onShutdown);
  }

  private handleKeyDown(event: KeyboardEvent) {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }

    switch (event.code) {
      case "ArrowUp":
        event.preventDefault();
        this.move("up");
        break;
      case "ArrowDown":
        event.preventDefault();
        this.move("down");
        break;
      case "ArrowLeft":
        if (this.options.allowHorizontalNavigation) {
          event.preventDefault();
          this.move("left");
        }
        break;
      case "ArrowRight":
        if (this.options.allowHorizontalNavigation) {
          event.preventDefault();
          this.move("right");
        }
        break;
      case "Enter":
      case "NumpadEnter":
        event.preventDefault();
        this.activateFocused();
        break;
      case "Space":
        if (this.options.allowSpaceActivation) {
          event.preventDefault();
          this.activateFocused();
        }
        break;
      default:
        break;
    }
  }

  private findNeighbor(direction: Direction) {
    if (this.entries.length === 0) {
      return -1;
    }

    if (this.focusedIndex < 0) {
      return direction === "up" || direction === "left"
        ? this.findLinearIndex(this.entries.length - 1, -1)
        : this.findLinearIndex(0, 1);
    }

    const current = this.entries[this.focusedIndex];
    if (current && current.metadata.row !== undefined && current.metadata.column !== undefined) {
      return this.findGridNeighbor(this.focusedIndex, current, direction);
    }

    return direction === "up" || direction === "left"
      ? this.findLinearNeighbor(this.focusedIndex, -1)
      : this.findLinearNeighbor(this.focusedIndex, 1);
  }

  private findGridNeighbor(
    currentIndex: number,
    current: RegisteredUiNavigationItem,
    direction: Direction,
  ) {
    const currentRow = current.metadata.row;
    const currentColumn = current.metadata.column;
    if (currentRow === undefined || currentColumn === undefined) {
      return -1;
    }

    const candidates = this.entries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry, index }) => {
        if (!entry.enabled || index === currentIndex) {
          return false;
        }

        const row = entry.metadata.row;
        const column = entry.metadata.column;
        if (row === undefined || column === undefined) {
          return false;
        }

        if (direction === "up") return row < currentRow;
        if (direction === "down") return row > currentRow;
        if (row !== currentRow) {
          return false;
        }
        if (direction === "left") return column < currentColumn;
        return column > currentColumn;
      });

    if (candidates.length === 0) {
      return -1;
    }

    candidates.sort((left, right) => {
      const leftRow = left.entry.metadata.row ?? 0;
      const leftColumn = left.entry.metadata.column ?? 0;
      const rightRow = right.entry.metadata.row ?? 0;
      const rightColumn = right.entry.metadata.column ?? 0;

      const leftPrimary = this.primaryDistance(direction, currentRow, currentColumn, leftRow, leftColumn);
      const rightPrimary = this.primaryDistance(direction, currentRow, currentColumn, rightRow, rightColumn);
      if (leftPrimary !== rightPrimary) {
        return leftPrimary - rightPrimary;
      }

      const leftSecondary = this.secondaryDistance(direction, currentRow, currentColumn, leftRow, leftColumn);
      const rightSecondary = this.secondaryDistance(direction, currentRow, currentColumn, rightRow, rightColumn);
      if (leftSecondary !== rightSecondary) {
        return leftSecondary - rightSecondary;
      }

      return left.index - right.index;
    });

    return candidates[0]?.index ?? -1;
  }

  private primaryDistance(
    direction: Direction,
    currentRow: number,
    currentColumn: number,
    row: number,
    column: number,
  ) {
    if (direction === "up") return currentRow - row;
    if (direction === "down") return row - currentRow;
    if (direction === "left") return currentColumn - column;
    return column - currentColumn;
  }

  private secondaryDistance(
    direction: Direction,
    currentRow: number,
    currentColumn: number,
    row: number,
    column: number,
  ) {
    if (direction === "up" || direction === "down") {
      return Math.abs(column - currentColumn);
    }
    return Math.abs(row - currentRow);
  }

  private findLinearNeighbor(startIndex: number, step: 1 | -1) {
    const next = this.findLinearIndex(startIndex + step, step);
    if (next >= 0) {
      return next;
    }

    if (!this.options.allowWrap) {
      return -1;
    }

    return step > 0
      ? this.findLinearIndex(0, 1)
      : this.findLinearIndex(this.entries.length - 1, -1);
  }

  private findLinearIndex(startIndex: number, step: 1 | -1) {
    for (let index = startIndex; index >= 0 && index < this.entries.length; index += step) {
      if (this.entries[index]?.enabled) {
        return index;
      }
    }
    return -1;
  }

  private findIndexForSnapshot(
    snapshot: UiNavigationSnapshot,
    options: UiNavigationRestoreOptions,
  ) {
    if (snapshot.key) {
      const keyMatch = this.entries.findIndex((entry) => entry.enabled && entry.metadata.key === snapshot.key);
      if (keyMatch >= 0) {
        return keyMatch;
      }
    }

    if (snapshot.row !== undefined && snapshot.column !== undefined) {
      const coordinateMatch = this.entries.findIndex((entry) => (
        entry.enabled
        && entry.metadata.row === snapshot.row
        && entry.metadata.column === snapshot.column
      ));
      if (coordinateMatch >= 0) {
        return coordinateMatch;
      }
    }

    const sameRowFallback = this.findClosestIndex(snapshot, true);
    if (sameRowFallback >= 0) {
      return sameRowFallback;
    }

    const closestFallback = this.findClosestIndex(snapshot, false);
    if (closestFallback >= 0) {
      return closestFallback;
    }

    if (options.fallbackKey) {
      const fallbackKeyMatch = this.entries.findIndex((entry) => (
        entry.enabled && entry.metadata.key === options.fallbackKey
      ));
      if (fallbackKeyMatch >= 0) {
        return fallbackKeyMatch;
      }
    }

    if (snapshot.index !== undefined && this.entries[snapshot.index]?.enabled) {
      return snapshot.index;
    }

    return -1;
  }

  private applyStyle(entry: RegisteredUiNavigationItem) {
    entry.applyStyle?.({
      focused: this.entries[this.focusedIndex] === entry,
      hovered: entry.hovered,
      enabled: entry.enabled,
    });
  }

  private makeSnapshot(entry: RegisteredUiNavigationItem, index: number): UiNavigationSnapshot {
    return {
      index,
      key: entry.metadata.key,
      row: entry.metadata.row,
      column: entry.metadata.column,
    };
  }

  private findClosestIndex(snapshot: UiNavigationSnapshot, sameRowOnly: boolean) {
    const targetRow = snapshot.row;
    if (targetRow === undefined) {
      return -1;
    }

    const targetColumn = snapshot.column ?? 0;
    const candidates = this.entries
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => {
        if (!entry.enabled) {
          return false;
        }

        const row = entry.metadata.row;
        if (row === undefined) {
          return false;
        }

        return !sameRowOnly || row === targetRow;
      });

    if (candidates.length === 0) {
      return -1;
    }

    candidates.sort((left, right) => {
      const leftRow = left.entry.metadata.row ?? 0;
      const rightRow = right.entry.metadata.row ?? 0;
      if (!sameRowOnly) {
        const leftRowDistance = Math.abs(leftRow - targetRow);
        const rightRowDistance = Math.abs(rightRow - targetRow);
        if (leftRowDistance !== rightRowDistance) {
          return leftRowDistance - rightRowDistance;
        }
      }

      const leftColumn = left.entry.metadata.column ?? 0;
      const rightColumn = right.entry.metadata.column ?? 0;
      const leftColumnDistance = Math.abs(leftColumn - targetColumn);
      const rightColumnDistance = Math.abs(rightColumn - targetColumn);
      if (leftColumnDistance !== rightColumnDistance) {
        return leftColumnDistance - rightColumnDistance;
      }

      return left.index - right.index;
    });

    return candidates[0]?.index ?? -1;
  }

  private detachEntry(entry: RegisteredUiNavigationItem) {
    entry.target.off("pointerover", entry.onPointerOver);
    entry.target.off("pointerout", entry.onPointerOut);
    entry.target.off("pointerdown", entry.onPointerDown);
    entry.target.off("destroy", entry.onDestroy);
  }

  private unregister(entry: RegisteredUiNavigationItem) {
    const index = this.entries.indexOf(entry);
    if (index < 0) {
      return;
    }

    if (index === this.focusedIndex) {
      this.lastSnapshot = this.makeSnapshot(entry, index);
      this.focusedIndex = -1;
    } else if (index < this.focusedIndex) {
      this.focusedIndex -= 1;
    }

    this.detachEntry(entry);
    this.entries.splice(index, 1);
  }
}
