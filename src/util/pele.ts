import { ok as assert, equal as assertEqual } from "devlop";
import { Element, ElementContent } from "hast";
import ClassList from "hast-util-class-list";
import { fromHtml } from "hast-util-from-html";
import { selectAll } from "hast-util-select";
import { toText } from "hast-util-to-text";
import { renderAsync } from "pele/lazy";
import { Plugin } from "unified";
import { SKIP, visitParents } from "unist-util-visit-parents";

import { PreprocessedFile } from "../emitters.js";
import { resolveInternalLink } from "./wikilink.js";

export function pelePlugin(all: PreprocessedFile[]): Plugin {
	return function () {
		return async function (tree, vf) {
			const current = vf.data.file;
			assert(current, "expected PrepocessedFile in data");

			const diagrams: Array<{
				parent: Element;
				diagram: string;
			}> = [];

			visitParents(
				tree,
				{ type: "element", tagName: "code" },
				(node: Element, ancestors: Element[]) => {
					assertEqual(node.tagName, "code");
					const codeClasses = ClassList(node);
					if (!codeClasses.contains("language-mermaid")) {
						return SKIP;
					}
					const parent = ancestors.at(-1);
					if (parent?.tagName !== "pre") {
						return SKIP;
					}
					const parentClasses = ClassList(parent);
					parentClasses.add("pele");

					const diagram = toText(node, { whitespace: "pre" });
					diagrams.push({ parent, diagram });
				},
			);

			await Promise.all(
				diagrams.map(async ({ parent, diagram }) => {
					const { svg } = await renderAsync(diagram);
					const tree = fromHtml(svg, { fragment: true });
					for (const a of selectAll("a.internal-link", tree)) {
						const destination = a.properties.href;
						if (!destination) continue;
						const link = resolveInternalLink(destination, current, all);
						a.properties.href = link.href;
					}

					parent.children = tree.children as ElementContent[];
				}),
			);
		};
	};
}
