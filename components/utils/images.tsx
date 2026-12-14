"use client";
import { createContext, useContext, type ReactNode } from "react";

/** Turns a picture name (the <hash> in img:<hash>) into a URL the browser can show, or undefined if unknown.
 *  The app will provide one backed by the database; /dev provides an in-memory one. */
export type ImageResolver = (hash: string) => string | undefined;

/** Saves a picture file and returns its `img:<hash>` reference. */
export type ImageAdder = (file: File) => Promise<string>;

const Ctx = createContext<ImageResolver>(() => undefined);
const AddCtx = createContext<ImageAdder | undefined>(undefined);

export function ImageProvider({
  resolve,
  add,
  children,
}: {
  resolve: ImageResolver;
  add?: ImageAdder;
  children: ReactNode;
}) {
  return (
    <Ctx.Provider value={resolve}>
      <AddCtx.Provider value={add}>{children}</AddCtx.Provider>
    </Ctx.Provider>
  );
}

export const useImageResolver = () => useContext(Ctx);
export const useImageAdder = () => useContext(AddCtx);
