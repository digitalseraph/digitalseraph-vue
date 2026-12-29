/**
 * Why a file stays here:
 * - `tooLarge`, `unsupported`: the server would refuse it.
 * - `unreadable`: the browser cannot read the file.
 * - `damaged`: its structure is incomplete or wrong, so nobody can say what it holds.
 * - `hidden`: it holds data that cannot be removed here.
 * - `turned`: without its hidden data the picture would turn.
 * - `photo`: the JPEG could not be drawn again.
 */
export type RefusalReason = "tooLarge" | "unsupported" | "unreadable" | "damaged" | "hidden" | "turned" | "photo";

/** The file must not be uploaded, neither cleaned nor as it is. */
export class ImageRefusal extends Error {
  constructor(readonly reason: RefusalReason, options?: ErrorOptions) {
    super(`The image was refused: ${reason}`, options);
  }
}

/** Stops at a file whose structure is not what the format says. Call it on every length before its use. */
export function assertIntact(isIntact: boolean): asserts isIntact {
  if (!isIntact) throw new ImageRefusal("damaged");
}
