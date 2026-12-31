-- Generated from content/skill-kinds.ts by tools/compile-kinds.mjs.
import Std

namespace OpenSha.Roster

def compulsory : List String := [
  "msgs-263-classic/sk-265",
  "msgs-3120-classic/sk-3121",
  "msgs-3120-classic/sk-3122",
  "咆哮",
  "空城",
  "马术",
  "奇才",
  "救援",
  "谦逊",
  "无双",
  "msgs-4367-classic/sk-4369",
  "msgs-3956-classic/sk-3963",
  "msgs-2762-classic/sk-2773",
  "msgs-3004-classic/sk-3642",
  "msgs-2468-classic/sk-2470",
  "msgs-13406-classic/sk-13408",
  "msgs-3521-classic/sk-3522",
  "msgs-2200-classic/sk-2201",
  "msgs-1541-classic/sk-1539",
  "msgs-3345-classic/sk-3346",
  "msgs-3170-classic/sk-3173",
  "msgs-3664-classic/sk-3667",
  "msgs-1556-classic/sk-4778",
  "msgs-13237-classic/sk-13241"
]

theorem compulsory_unique : compulsory.Nodup := by decide

end OpenSha.Roster
