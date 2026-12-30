import OpenSha.Intent

namespace OpenSha.Reserve

def names := ((Deck.rows.filter (·.family != 3)).map (·.name)).eraseDups

def matchesUse (w : ReserveWindow) (c : Command) :=
  w.ref > 0 && names[w.ref-1]? == some (Intent.effective c)

end OpenSha.Reserve
