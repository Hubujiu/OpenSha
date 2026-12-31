-- Generated from docs/roster.md by node tools/roster/index.mjs --write.
import OpenSha.Roster

namespace OpenSha.Roster

def reviewedVersions : List String := [
  "msgs-1931-classic",
  "msgs-228-classic",
  "msgs-351-classic",
  "msgs-359-classic",
  "msgs-355-classic",
  "msgs-1016-classic",
  "msgs-1932-classic",
  "msgs-1536-classic",
  "msgs-2136-classic",
  "msgs-2078-classic"]

def reviewedNames := reviewedVersions.map fun k => (identityBindings.lookup k).getD ""

end OpenSha.Roster
