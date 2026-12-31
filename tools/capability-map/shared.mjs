import assert from 'node:assert/strict';
import {concepts} from './concepts.mjs';

export const distinct=values=>[...new Set(values)].sort();
export const words=s=>s.trim().split(/\s+/).filter(Boolean);

export function index(rows,key,label){
  const result=new Map();
  for(const row of rows){
    const id=key(row);
    assert(id!==undefined&&id!==''&&!result.has(id),'Invalid or duplicate '+label+' '+id);
    result.set(id,row);
  }
  return result;
}

export function exact(actual,expected,label){
  const a=new Set(actual),b=new Set(expected);
  const missing=[...b].filter(x=>!a.has(x)),extra=[...a].filter(x=>!b.has(x));
  assert(!missing.length&&!extra.length,label+' missing ['+missing+'] unexpected ['+extra+']');
}

export function tags(value,where){
  const result=words(value);
  assert(result.length&&result.length===new Set(result).size,'Missing or duplicate concepts at '+where);
  for(const tag of result)assert(Object.hasOwn(concepts,tag),'Unknown concept '+tag+' at '+where);
  return result;
}

// Group rows by shared meaning for review. Never infer an operation from
// a similar spelling, and require each item exactly once in both directions.
export function expand(groups,expected,label){
  const pairs=groups.flatMap(([meaning,items])=>words(items).map(item=>[item,tags(meaning,item)]));
  const entries=index(pairs,p=>p[0],label);
  exact(entries.keys(),expected,label);
  return Object.fromEntries(pairs);
}
