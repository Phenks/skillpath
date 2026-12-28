import assert from "node:assert/strict";
import skills from "./src/skills.json" with {type:"json"};
import catalog from "./src/catalog.json" with {type:"json"};
const seen=new Set();
let total=0;
for(const s of skills){
 assert.ok(Number.isInteger(s.id)&&!seen.has(s.id),s.name);
 assert.ok(catalog.levels[s.level],s.name);
 assert.ok(s.goal&&s.unit&&s.name&&s.desc,s.name);
 assert.ok(Array.isArray(s.parents)&&Array.isArray(s.sources),s.name);
 assert.equal(s.parents.length,new Set(s.parents).size,s.name);
 if(s.id!==0)assert.ok(s.parents.length,s.name);
 for(const id of s.parents){
   assert.ok(seen.has(id),s.name+" has missing or out-of-order predecessor "+id);
   total++;
 }
 if(s.requires)assert.ok(seen.has(s.requires.id),s.name);
 for(const url of s.sources)assert.equal(new URL(url).protocol,"https:");
 seen.add(s.id);
}
console.log(skills.length+" skills, "+total+" recommendations, "+catalog.levels.length+" levels.");
