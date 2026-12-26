import { programs } from "./generated.ts";

export type Rule = keyof typeof programs;
type Code = readonly [arity: number, program: readonly (readonly [number, number])[]];
const code: Readonly<Record<Rule, Code>> = programs;

// Host interpreter for OpenSha.VM. Only generated, immutable instructions
// are executed. No jump instructions, callbacks, parsing or dynamic eval.
export function rule(name: Rule, ...args: number[]): number {
  const [arity, instructions] = code[name];
  if (args.length !== arity || !args.every(Number.isSafeInteger)) throw new Error("Invalid input to " + name);
  const stack: number[] = [];
  let top = 0;
  for (let i = 0; i < instructions.length; i++) {
    const instr = instructions[i], op = instr[0], operand = instr[1];
    if (op === 0) { stack[top++] = operand; continue; }
    if (op === 1) { stack[top++] = args[operand]; continue; }
    if (top < (op === 9 ? 3 : 2)) throw new Error("Invalid bytecode in " + name);
    const y = stack[--top], x = stack[top-1];
    switch (op) {
      case 2: stack[top-1] = x + y; break;
      case 3: stack[top-1] = x - y; break;
      case 4: stack[top-1] = Math.min(x,y); break;
      case 5: stack[top-1] = Math.max(x,y); break;
      case 6: stack[top-1] = Number(x === y); break;
      case 7: stack[top-1] = Number(x <= y); break;
      case 8: stack[top-1] = Number(x < y); break;
      case 9:
        top--;
        stack[top-1] = stack[top-1] === 1 ? x : y;
        break;
      default: throw new Error("Unknown opcode in " + name);
    }
    if (!Number.isSafeInteger(stack[top-1])) throw new Error("Unsafe arithmetic in " + name);
  }
  if (top !== 1 || !Number.isSafeInteger(stack[0])) throw new Error("Invalid output of " + name);
  return stack[0];
}
