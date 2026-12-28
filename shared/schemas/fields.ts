import { z } from "zod";

// The parts the content schemas share, with messages written for the author: the admin form shows them as they are.

const NOT_EMPTY = "Must not be empty";

/** Refuses a missing or blank text, and changes nothing: spaces around a text stay. */
export const requiredText = z.string(NOT_EMPTY).regex(/\S/, NOT_EMPTY);

export const requiredNumber = z.number("Must be a number");

/** May be empty. It is missing only in a document that was never saved. */
export const listOf = <T extends z.ZodType>(item: T) => z.array(item, "Must be a list, so add an item");

export const requiredGroup = <T extends z.ZodRawShape>(shape: T) => z.object(shape, "Must be filled in");
