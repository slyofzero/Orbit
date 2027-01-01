"use client";
// Holds one of Today's views (Day, Left over, Mistakes) and plays the move when it turns into another (lib/placeMoves.ts).
// A class, because only getSnapshotBeforeUpdate sees the old view while it still stands.

import { Component, createRef, type ReactNode } from "react";
import { rememberState } from "@/components/app/PageTravel";
import { movePlaces, pictureOf, type LeftView, type PlaceView } from "@/lib/placeMoves";

interface Props {
  view: PlaceView;
  children: ReactNode;
}

export class PlaceMoves extends Component<Props> {
  private root = createRef<HTMLDivElement>();
  private end: (() => void) | null = null;

  getSnapshotBeforeUpdate(before: Props): LeftView | null {
    const root = this.root.current;
    if (!root || before.view === this.props.view) return null;
    this.end?.(); // a second click while the first move still runs
    return pictureOf(before.view, root, rememberState(root));
  }

  componentDidUpdate(_before: Props, _state: unknown, left: LeftView | null) {
    if (left && this.root.current) this.end = movePlaces(this.props.view, this.root.current, left);
  }

  componentWillUnmount() {
    this.end?.();
  }

  render() {
    return <div ref={this.root}>{this.props.children}</div>;
  }
}
