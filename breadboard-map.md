# Half-Size 400-Point Breadboard Wiring Map

Reference schematic: `Screenshot 2026-12-19 111643.png`
Circuit: **SCR DC Motor Speed Control** (PUT `BC557` + `BC547` equivalent driving `BT151` SCR, `12V` RMS `50Hz` AC half-wave supply, `9V` DC control bias).

## Breadboard Rail Assignment

| Rail | Net | Purpose |
|---|---|---|
| `top+` | `NET_12V_AC` | 12V AC tap from `TR1` |
| `top-` | `NET_GND` | Common 0V / GND (upper bus) |
| `bot+` | `NET_BAT_POS` | +9V DC from `BAT1` |
| `bot-` | `NET_GND` | Common 0V / GND (lower bus, bridged via `W1`) |

Top strip (`a`–`e`) and bottom strip (`f`–`j`) are internally connected vertically per column `1..30` and isolated across the center trench.

## Component Pinouts & Hole Placement

| Component | Part / Value | Orientation / Color Bands | Pin → Hole (Net) |
|---|---|---|---|
| **Q1** | `BC557` (PNP, TO-92) | Flat face front (`+Z`), L→R: `C-B-E` | `C`→`9c` (`NET_Q1C_Q2B`), `B`→`10c` (`NET_PUT_GATE`), `E`→`11c` (`NET_PUT_ANODE`) |
| **Q2** | `BC547` (NPN, TO-92) | Flat face front (`+Z`), L→R: `C-B-E` | `C`→`14c` (`NET_PUT_GATE`), `B`→`15c` (`NET_Q1C_Q2B`), `E`→`16c` (`NET_PUT_CATHODE`) |
| **U1** | `BT151` (SCR, TO-220) | Front face (`+Z`), L→R: `K-A-G`, tab=`A` | `K`→`23c` (`NET_GND`), `A`→`24c` (`NET_SCR_ANODE`), `G`→`25c` (`NET_SCR_GATE`) |
| **D2** | `1N4007` (DO-41) | Vertical, silver cathode band at `27top+` | `K`→`27top+` (`NET_12V_AC`), `A`→`27c` (`NET_SCR_ANODE`) |
| **R1** | `3.9kΩ` (1/4W 5%) | Vertical · Orange, White, Red, Gold | `p1`→`5top+` (`NET_12V_AC`), `p2`→`5b` (`NET_R1_RV1`) |
| **R6** | `10kΩ` (1/4W 5%) | Vertical · Brown, Black, Orange, Gold | `p1`→`10bot+` (`NET_BAT_POS`), `p2`→`10h` (`NET_PUT_GATE`) |
| **R2** | `10kΩ` (1/4W 5%) | Horizontal · Brown, Black, Orange, Gold | `p1`→`10g` (`NET_PUT_GATE`), `p2`→`14g` (`NET_GND`) |
| **R3** | `1kΩ` (1/4W 5%) | Horizontal · Brown, Black, Red, Gold | `p1`→`16d` (`NET_PUT_CATHODE`), `p2`→`20d` (`NET_SCR_GATE`) |
| **R4** | `10kΩ` (1/4W 5%) | Vertical · Brown, Black, Orange, Gold | `p1`→`20b` (`NET_SCR_GATE`), `p2`→`20top-` (`NET_GND`) |

## Off-Board Modules

| Module | Part / Value | Placement | Terminals |
|---|---|---|---|
| **TR1** | `TRAN-2P3S` (12V-0-12V) | Upper-left | `12V`, `0` |
| **RV1** | `B10K` (10kΩ Pot) | Lower-left | `1`, `W`, `3` |
| **BAT1** | `9V DC` (6F22) | Bottom-left | `+`, `-` |
| **MOTOR** | `DC-MOTOR` (12V) | Right side | `+`, `-` |

## Breadboard Jumper Table

| Step | ID | From | To | Color | Net |
|---|---|---|---|---|---|
| 10 | `W1` | `1top-` | `1bot-` | Black | `NET_GND` |
| 11 | `W2` | `10b` | `14b` | Green | `NET_PUT_GATE` |
| 12 | `W3` | `9a` | `15a` | Cyan | `NET_Q1C_Q2B` |
| 13 | `W4` | `10f` | `10e` | Green | `NET_PUT_GATE` |
| 14 | `W5` | `14j` | `14bot-` | Black | `NET_GND` |
| 15 | `W6` | `20e` | `25e` | Yellow | `NET_SCR_GATE` |
| 16 | `W7` | `23a` | `23top-` | Black | `NET_GND` |
| 17 | `W8` | `24d` | `27d` | Purple | `NET_SCR_ANODE` |

## Off-Board Lead Table

| Step | ID | From | To | Color | Net |
|---|---|---|---|---|---|
| 18 | `L1` | `TR1 12V` | `2top+` | Red | `NET_12V_AC` |
| 19 | `L2` | `TR1 0` | `2top-` | Black | `NET_GND` |
| 20 | `L3` | `BAT1 +` | `6bot+` | Red | `NET_BAT_POS` |
| 21 | `L4` | `BAT1 -` | `4bot-` | Black | `NET_GND` |
| 22 | `L5` | `RV1 1` | `5e` | Blue | `NET_R1_RV1` |
| 23 | `L6` | `RV1 W` | `11e` | Orange | `NET_PUT_ANODE` |
| 24 | `L7` | `RV1 3` | `2bot-` | Black | `NET_GND` |
| 25 | `L8` | `MOTOR +` | `28top+` | Red | `NET_12V_AC` |
| 26 | `L9` | `MOTOR -` | `27e` | Purple | `NET_SCR_ANODE` |

## Operating Summary

- Control voltage `V_G = 9V × (10k / (10k + 10k)) = 4.5V` (PUT peak point `V_P ≈ 5.15V`).
- Timing divider `V_wiper = 16.97·sin(θ) × (10k·r / 13.9k)`.
- Cutoff below `r ≈ 0.42`; smooth half-wave phase control from `α = 90°` down to `α ≈ 24.9°` at `r = 1.0`.
- Oscilloscope Channel A probe connects to `NET_SCR_ANODE` (`U1.A` / `D2.A` / `MOTOR.-`).
