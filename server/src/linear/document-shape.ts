import {
  type FieldNode,
  type FragmentDefinitionNode,
  Kind,
  parse,
  type SelectionSetNode,
  valueFromASTUntyped,
} from "graphql";

/**
 * What a GraphQL document asks Linear for, for tests: the field at a dotted path (fragments
 * spread in), with its arguments as plain values and the names of the fields it selects.
 */
export function fieldAt(
  document: { toString(): string },
  path: string,
): {
  args: Record<string, unknown>;
  fields: string[];
  field: (sub: string) => ReturnType<typeof fieldAt>;
} {
  const ast = parse(document.toString());
  const fragments = new Map(
    ast.definitions
      .filter((d): d is FragmentDefinitionNode => d.kind === Kind.FRAGMENT_DEFINITION)
      .map((d) => [d.name.value, d]),
  );
  const fieldsOf = (set: SelectionSetNode | undefined): FieldNode[] =>
    (set?.selections ?? []).flatMap((s) => {
      if (s.kind === Kind.FIELD) return [s];
      if (s.kind === Kind.FRAGMENT_SPREAD)
        return fieldsOf(fragments.get(s.name.value)?.selectionSet);
      return fieldsOf(s.selectionSet);
    });
  const operation = ast.definitions.find((d) => d.kind === Kind.OPERATION_DEFINITION);
  if (!operation || operation.kind !== Kind.OPERATION_DEFINITION) throw new Error("no operation");

  const describe = (field: FieldNode, at: string): ReturnType<typeof fieldAt> => ({
    args: Object.fromEntries(
      (field.arguments ?? []).map((a) => [a.name.value, valueFromASTUntyped(a.value, {})]),
    ),
    fields: fieldsOf(field.selectionSet).map((f) => f.name.value),
    field: (sub) => walk(field.selectionSet, sub, at),
  });
  const walk = (set: SelectionSetNode | undefined, dotted: string, at: string) => {
    let current: FieldNode | undefined;
    let selections = set;
    for (const name of dotted.split(".")) {
      current = fieldsOf(selections).find((f) => (f.alias ?? f.name).value === name);
      if (!current) throw new Error(`no field ${at ? `${at}.` : ""}${dotted} in the document`);
      selections = current.selectionSet;
    }
    return describe(current as FieldNode, at ? `${at}.${dotted}` : dotted);
  };
  return walk(operation.selectionSet, path, "");
}
