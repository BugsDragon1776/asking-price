"""The Brasswick palette: dusk light, cool shadows, warm windows.

Each ramp runs outline (0) -> shadow (1) -> base (2) -> light (3) -> highlight (4).
Outlines are dark hues of their own colour, never pure black.
"""

INK = "#141924"

BRICK = ["#3b1f1d", "#6a382d", "#8a4a38", "#a65f47", "#c27c5e"]
CREAM = ["#4a4033", "#9e9178", "#c9bc9f", "#e2d7bc", "#f3ecdb"]
SIDING = ["#1e2738", "#3a4860", "#50627d", "#6a7f9b", "#8ca1bb"]
SAGE = ["#1e3027", "#3c5945", "#54745a", "#6f9174", "#93b196"]
STONE = ["#423725", "#857252", "#ad9970", "#c9b58c", "#e2d3ad"]
CONCRETE = ["#262b35", "#575e6d", "#727a89", "#8e96a4", "#b1b8c4"]
GLASS = ["#152132", "#253c58", "#355676", "#5279a0", "#94bbdb"]
PLUM = ["#271a33", "#46305a", "#5e4378", "#7b5d98", "#a084bb"]
WOOD = ["#38231a", "#64402d", "#85573b", "#a2714d", "#c29068"]
COPPER = ["#173430", "#2c5c53", "#3f7c6d", "#5c9e8a", "#8cc6ae"]

# Roofs are authored in this neutral ramp only, so an owner's colour is a clean swap at runtime.
ROOF = ["#191d29", "#2c3242", "#3d4558", "#525c73", "#6b7792"]

# Flags (the Ashcombe Building flagpole) use their own ramp for the same reason.
FLAG = ["#4b4134", "#b8ab8d", "#e3d8bd", "#f4eddc"]

# Window light. Vacant buildings swap LIT -> DARK.
LIT = ["#6b3f1c", "#e8963e", "#ffc967", "#fff0c2"]
DARK = ["#141b28", "#232d40", "#2e3b53", "#4a5b78"]

GOLD = ["#5c4210", "#9c7420", "#e3b341", "#f5d77a", "#fff4cc"]
CRIMSON = ["#3d121b", "#8e2b3a", "#b8394a", "#d64b5a", "#f08a94"]
TEAL = ["#0b3530", "#157062", "#2bb39a", "#5ad1b9", "#9ae9d6"]

LEAF = ["#16301f", "#25523a", "#367049", "#4f9259", "#79b872"]
TRUNK = ["#2e2119", "#4f3a2b", "#6d523c"]

ASPHALT = ["#1a1f2b", "#222837", "#2a3142", "#353d50"]
PAVE = ["#30374a", "#3c4458", "#495268", "#5a6479", "#707a90"]
LANE = "#c9c09a"

# Awning / signage accents.
MUSTARD = ["#4f3a10", "#a87a26", "#d9a441", "#efc66a"]
INDIGO = ["#1c1a3d", "#34306e", "#4b4596", "#6a63b8"]
PINK = "#ff7fb0"
FOREST = ["#12261d", "#1f3f30", "#2c5743", "#3e7259"]
WHITE = "#f4efe4"
OFFWHITE = "#d8d2c4"

# Ground plate for independent owners (ground, forecourt, rim). Exported to the
# TS atlas; owned plates mix in the owner's colour at runtime.
PLATE = {"locals": ["#1f2535", "#283041", "#343d52"]}
BG = "#0e1219"
