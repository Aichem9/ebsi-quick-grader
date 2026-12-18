import "server-only";
import { extractText, getDocumentProxy } from "unpdf";

export async function pdfText(data: Uint8Array) {
  const doc = await getDocumentProxy(new Uint8Array(data));
  const { text } = await extractText(doc, { mergePages: true });
  return text;
}
