// RTS3DS - starter real-time strategy prototype for (New) Nintendo 3DS.
//
// Top screen:    battlefield view with a cursor.
// Bottom screen: minimap (tap to move the camera) + status.
//
// Controls:
//   Circle Pad  move cursor (pushing against the screen edge scrolls)
//   D-Pad       scroll camera
//   A           tap = select unit under cursor, hold + move = box select
//   B           order selected units to move to the cursor
//   Y           select all your units
//   X           restart match
//   START       quit

#include <3ds.h>
#include <citro2d.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#ifndef APP_VERSION
#define APP_VERSION "dev"
#endif

#define TOP_W 400
#define TOP_H 240
#define BOT_W 320
#define BOT_H 240

#define MAP_W 1200
#define MAP_H 720

#define MINIMAP_Y 48
#define MINIMAP_SCALE ((float)BOT_W / MAP_W) // 1200x720 -> 320x192

#define MAX_UNITS 64
#define UNIT_R 6.0f
#define UNIT_SPEED 1.2f
#define ATTACK_RANGE 40.0f
#define ENEMY_SIGHT 90.0f
#define ATTACK_DAMAGE 4.0f
#define ATTACK_COOLDOWN 30 // frames

#define CURSOR_SPEED 4.0f
#define SCROLL_SPEED 5.0f

typedef enum { TEAM_PLAYER, TEAM_ENEMY } Team;

typedef struct {
	bool alive;
	Team team;
	float x, y;   // world position
	float tx, ty; // move target
	bool moving;
	bool selected;
	float hp, maxHp;
	int cooldown;
	int shotTarget; // unit index of last shot, for the tracer line
	int shotTimer;
} Unit;

static Unit units[MAX_UNITS];
static float camX, camY;                       // top-left of the view, world space
static float curX = TOP_W / 2, curY = TOP_H / 2; // cursor, screen space
static bool boxing;
static float boxX0, boxY0;                     // box-select anchor, world space
static float markerX, markerY;
static int markerTimer;

static float clampf(float v, float lo, float hi) { return v < lo ? lo : (v > hi ? hi : v); }

static float unitDist(const Unit* a, const Unit* b) {
	float dx = a->x - b->x, dy = a->y - b->y;
	return sqrtf(dx * dx + dy * dy);
}

static void clampCamera(void) {
	camX = clampf(camX, 0, MAP_W - TOP_W);
	camY = clampf(camY, 0, MAP_H - TOP_H);
}

static void spawnUnit(Team team, float x, float y) {
	for (int i = 0; i < MAX_UNITS; i++) {
		if (units[i].alive) continue;
		Unit* u = &units[i];
		memset(u, 0, sizeof(*u));
		u->alive = true;
		u->team = team;
		u->x = u->tx = x;
		u->y = u->ty = y;
		u->maxHp = u->hp = (team == TEAM_PLAYER) ? 60.0f : 50.0f;
		u->shotTarget = -1;
		return;
	}
}

static void resetGame(void) {
	memset(units, 0, sizeof(units));
	for (int i = 0; i < 10; i++)
		spawnUnit(TEAM_PLAYER, 120 + (i % 5) * 18, 330 + (i / 5) * 18);
	for (int i = 0; i < 14; i++)
		spawnUnit(TEAM_ENEMY, 900 + (i % 7) * 20, 200 + (i / 7) * 22 + (i % 3) * 120);
	camX = 0;
	camY = MAP_H / 2 - TOP_H / 2;
	boxing = false;
	markerTimer = 0;
}

static int nearestEnemy(int self, float maxDist) {
	int best = -1;
	float bestD = maxDist;
	for (int j = 0; j < MAX_UNITS; j++) {
		if (!units[j].alive || units[j].team == units[self].team) continue;
		float d = unitDist(&units[self], &units[j]);
		if (d <= bestD) { bestD = d; best = j; }
	}
	return best;
}

static void updateUnits(void) {
	for (int i = 0; i < MAX_UNITS; i++) {
		Unit* u = &units[i];
		if (!u->alive) continue;
		if (u->cooldown > 0) u->cooldown--;
		if (u->shotTimer > 0) u->shotTimer--;

		// Player units obey move orders first, then fight whatever is in range.
		// Enemy units chase anything they can see.
		float look = (u->team == TEAM_ENEMY) ? ENEMY_SIGHT : ATTACK_RANGE;
		int target = (u->team == TEAM_PLAYER && u->moving) ? -1 : nearestEnemy(i, look);

		if (target >= 0) {
			Unit* t = &units[target];
			if (unitDist(u, t) <= ATTACK_RANGE) {
				u->moving = false;
				if (u->cooldown <= 0) {
					t->hp -= ATTACK_DAMAGE;
					u->cooldown = ATTACK_COOLDOWN;
					u->shotTarget = target;
					u->shotTimer = 6;
					if (t->hp <= 0) { t->alive = false; t->selected = false; }
				}
				continue;
			}
			u->tx = t->x; u->ty = t->y; u->moving = true; // chase
		}

		if (u->moving) {
			float dx = u->tx - u->x, dy = u->ty - u->y;
			float d = sqrtf(dx * dx + dy * dy);
			if (d < UNIT_SPEED) { u->x = u->tx; u->y = u->ty; u->moving = false; }
			else { u->x += dx / d * UNIT_SPEED; u->y += dy / d * UNIT_SPEED; }
		}
	}

	// Cheap separation so units don't stack on one pixel.
	const float minD = UNIT_R * 2;
	for (int i = 0; i < MAX_UNITS; i++) {
		if (!units[i].alive) continue;
		for (int j = i + 1; j < MAX_UNITS; j++) {
			if (!units[j].alive) continue;
			float dx = units[j].x - units[i].x, dy = units[j].y - units[i].y;
			float d = sqrtf(dx * dx + dy * dy);
			if (d < minD && d > 0.01f) {
				float push = (minD - d) * 0.5f, nx = dx / d, ny = dy / d;
				units[i].x -= nx * push; units[i].y -= ny * push;
				units[j].x += nx * push; units[j].y += ny * push;
			}
		}
		units[i].x = clampf(units[i].x, UNIT_R, MAP_W - UNIT_R);
		units[i].y = clampf(units[i].y, UNIT_R, MAP_H - UNIT_R);
	}
}

static void finishBoxSelect(float wx, float wy) {
	float x0 = fminf(boxX0, wx), x1 = fmaxf(boxX0, wx);
	float y0 = fminf(boxY0, wy), y1 = fmaxf(boxY0, wy);
	bool tap = (x1 - x0 < 6 && y1 - y0 < 6);
	int nearest = -1;
	float nearestD = 12.0f;

	for (int i = 0; i < MAX_UNITS; i++) {
		Unit* u = &units[i];
		if (!u->alive || u->team != TEAM_PLAYER) continue;
		u->selected = false;
		if (tap) {
			float d = hypotf(u->x - wx, u->y - wy);
			if (d < nearestD) { nearestD = d; nearest = i; }
		} else if (u->x >= x0 && u->x <= x1 && u->y >= y0 && u->y <= y1) {
			u->selected = true;
		}
	}
	if (nearest >= 0) units[nearest].selected = true;
}

static void orderMove(float wx, float wy) {
	int n = 0;
	for (int i = 0; i < MAX_UNITS; i++) if (units[i].alive && units[i].selected) n++;
	if (n == 0) return;

	// Square-ish formation centred on the cursor.
	int cols = (int)ceilf(sqrtf((float)n));
	int rows = (n + cols - 1) / cols;
	int k = 0;
	for (int i = 0; i < MAX_UNITS; i++) {
		Unit* u = &units[i];
		if (!u->alive || !u->selected) continue;
		u->tx = clampf(wx + ((k % cols) - (cols - 1) / 2.0f) * 14, UNIT_R, MAP_W - UNIT_R);
		u->ty = clampf(wy + ((k / cols) - (rows - 1) / 2.0f) * 14, UNIT_R, MAP_H - UNIT_R);
		u->moving = true;
		k++;
	}
	markerX = wx; markerY = wy; markerTimer = 20;
}

static void handleInput(u32 kDown, u32 kHeld, u32 kUp) {
	circlePosition cp;
	hidCircleRead(&cp);
	if (abs(cp.dx) > 15) curX += cp.dx / 156.0f * CURSOR_SPEED;
	if (abs(cp.dy) > 15) curY -= cp.dy / 156.0f * CURSOR_SPEED;

	// Cursor pushing against an edge scrolls the camera.
	if (curX <= 0) camX -= SCROLL_SPEED;
	if (curX >= TOP_W - 1) camX += SCROLL_SPEED;
	if (curY <= 0) camY -= SCROLL_SPEED;
	if (curY >= TOP_H - 1) camY += SCROLL_SPEED;
	curX = clampf(curX, 0, TOP_W - 1);
	curY = clampf(curY, 0, TOP_H - 1);

	if (kHeld & KEY_DLEFT) camX -= SCROLL_SPEED;
	if (kHeld & KEY_DRIGHT) camX += SCROLL_SPEED;
	if (kHeld & KEY_DUP) camY -= SCROLL_SPEED;
	if (kHeld & KEY_DDOWN) camY += SCROLL_SPEED;

	if (kHeld & KEY_TOUCH) {
		touchPosition tp;
		hidTouchRead(&tp);
		if (tp.py >= MINIMAP_Y) {
			camX = tp.px / MINIMAP_SCALE - TOP_W / 2;
			camY = (tp.py - MINIMAP_Y) / MINIMAP_SCALE - TOP_H / 2;
		}
	}
	clampCamera();

	float wx = camX + curX, wy = camY + curY;

	if (kDown & KEY_A) { boxing = true; boxX0 = wx; boxY0 = wy; }
	if ((kUp & KEY_A) && boxing) { boxing = false; finishBoxSelect(wx, wy); }
	if (kDown & KEY_B) orderMove(wx, wy);
	if (kDown & KEY_Y)
		for (int i = 0; i < MAX_UNITS; i++)
			units[i].selected = units[i].alive && units[i].team == TEAM_PLAYER;
	if (kDown & KEY_X) resetGame();
}

static void drawOutline(float x, float y, float w, float h, u32 c) {
	C2D_DrawRectSolid(x, y, 0, w, 1, c);
	C2D_DrawRectSolid(x, y + h - 1, 0, w, 1, c);
	C2D_DrawRectSolid(x, y, 0, 1, h, c);
	C2D_DrawRectSolid(x + w - 1, y, 0, 1, h, c);
}

static void drawTop(void) {
	const u32 grid = C2D_Color32(0x4a, 0x6e, 0x38, 0xff);
	const u32 blue = C2D_Color32(0x3a, 0x7b, 0xff, 0xff);
	const u32 red = C2D_Color32(0xe0, 0x40, 0x40, 0xff);
	const u32 ring = C2D_Color32(0x7c, 0xff, 0x7c, 0xff);
	const u32 hpBg = C2D_Color32(0x20, 0x20, 0x20, 0xff);
	const u32 hpFg = C2D_Color32(0x60, 0xe0, 0x60, 0xff);
	const u32 tracer = C2D_Color32(0xff, 0xe0, 0x60, 0xff);
	const u32 white = C2D_Color32(0xff, 0xff, 0xff, 0xff);

	for (float gx = -fmodf(camX, 40); gx < TOP_W; gx += 40) C2D_DrawRectSolid(gx, 0, 0, 1, TOP_H, grid);
	for (float gy = -fmodf(camY, 40); gy < TOP_H; gy += 40) C2D_DrawRectSolid(0, gy, 0, TOP_W, 1, grid);

	if (markerTimer > 0) {
		markerTimer--;
		C2D_DrawCircleSolid(markerX - camX, markerY - camY, 0, 2 + markerTimer * 0.4f, ring);
	}

	for (int i = 0; i < MAX_UNITS; i++) {
		const Unit* u = &units[i];
		if (!u->alive) continue;
		float sx = u->x - camX, sy = u->y - camY;
		if (sx < -20 || sx > TOP_W + 20 || sy < -20 || sy > TOP_H + 20) continue;

		if (u->shotTimer > 0 && u->shotTarget >= 0 && units[u->shotTarget].alive) {
			const Unit* t = &units[u->shotTarget];
			C2D_DrawLine(sx, sy, tracer, t->x - camX, t->y - camY, tracer, 1.5f, 0);
		}
		if (u->selected) C2D_DrawCircleSolid(sx, sy, 0, UNIT_R + 2.5f, ring);
		C2D_DrawCircleSolid(sx, sy, 0, UNIT_R, u->team == TEAM_PLAYER ? blue : red);
		C2D_DrawRectSolid(sx - 7, sy - UNIT_R - 5, 0, 14, 2, hpBg);
		C2D_DrawRectSolid(sx - 7, sy - UNIT_R - 5, 0, 14 * (u->hp / u->maxHp), 2, hpFg);
	}

	if (boxing) {
		float bx = boxX0 - camX, by = boxY0 - camY;
		drawOutline(fminf(bx, curX), fminf(by, curY), fabsf(curX - bx) + 1, fabsf(curY - by) + 1, ring);
	}

	C2D_DrawRectSolid(curX - 5, curY, 0, 11, 1, white);
	C2D_DrawRectSolid(curX, curY - 5, 0, 1, 11, white);
}

static void drawBottom(C2D_TextBuf tbuf) {
	const u32 white = C2D_Color32(0xff, 0xff, 0xff, 0xff);
	const u32 grey = C2D_Color32(0xa0, 0xa0, 0xa0, 0xff);

	int mine = 0, theirs = 0, sel = 0;
	for (int i = 0; i < MAX_UNITS; i++) {
		if (!units[i].alive) continue;
		if (units[i].team == TEAM_PLAYER) { mine++; if (units[i].selected) sel++; }
		else theirs++;
	}

	char line[96];
	const char* state = theirs == 0 ? "  VICTORY! (X)" : (mine == 0 ? "  DEFEAT (X)" : "");
	snprintf(line, sizeof(line), "RTS3DS %s   Units %d (sel %d)  Enemy %d%s",
	         APP_VERSION, mine, sel, theirs, state);

	C2D_Text t1, t2;
	C2D_TextBufClear(tbuf);
	C2D_TextParse(&t1, tbuf, line);
	C2D_TextParse(&t2, tbuf, "A select  B move  Y all  X restart  Tap map");
	C2D_TextOptimize(&t1);
	C2D_TextOptimize(&t2);
	C2D_DrawText(&t1, C2D_WithColor, 4, 4, 0, 0.5f, 0.5f, white);
	C2D_DrawText(&t2, C2D_WithColor, 4, 24, 0, 0.45f, 0.45f, grey);

	C2D_DrawRectSolid(0, MINIMAP_Y, 0, BOT_W, BOT_H - MINIMAP_Y, C2D_Color32(0x2c, 0x44, 0x22, 0xff));
	for (int i = 0; i < MAX_UNITS; i++) {
		const Unit* u = &units[i];
		if (!u->alive) continue;
		u32 c = u->team == TEAM_PLAYER ? C2D_Color32(0x5a, 0x9b, 0xff, 0xff) : C2D_Color32(0xff, 0x50, 0x50, 0xff);
		C2D_DrawRectSolid(u->x * MINIMAP_SCALE - 1, MINIMAP_Y + u->y * MINIMAP_SCALE - 1, 0, 3, 3, c);
	}
	drawOutline(camX * MINIMAP_SCALE, MINIMAP_Y + camY * MINIMAP_SCALE,
	            TOP_W * MINIMAP_SCALE, TOP_H * MINIMAP_SCALE, white);
}

int main(int argc, char* argv[]) {
	gfxInitDefault();
	C3D_Init(C3D_DEFAULT_CMDBUF_SIZE);
	C2D_Init(C2D_DEFAULT_MAX_OBJECTS);
	C2D_Prepare();

	C3D_RenderTarget* top = C2D_CreateScreenTarget(GFX_TOP, GFX_LEFT);
	C3D_RenderTarget* bottom = C2D_CreateScreenTarget(GFX_BOTTOM, GFX_LEFT);
	C2D_TextBuf tbuf = C2D_TextBufNew(256);

	resetGame();

	while (aptMainLoop()) {
		hidScanInput();
		u32 kDown = hidKeysDown(), kHeld = hidKeysHeld(), kUp = hidKeysUp();
		if (kDown & KEY_START) break;

		handleInput(kDown, kHeld, kUp);
		updateUnits();

		C3D_FrameBegin(C3D_FRAME_SYNCDRAW);
		C2D_TargetClear(top, C2D_Color32(0x3a, 0x5a, 0x2a, 0xff));
		C2D_SceneBegin(top);
		drawTop();
		C2D_TargetClear(bottom, C2D_Color32(0x18, 0x18, 0x20, 0xff));
		C2D_SceneBegin(bottom);
		drawBottom(tbuf);
		C3D_FrameEnd(0);
	}

	C2D_TextBufDelete(tbuf);
	C2D_Fini();
	C3D_Fini();
	gfxExit();
	return 0;
}
