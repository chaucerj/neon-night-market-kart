![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/chaucerj/neon-night-market-kart/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/chaucerj/neon-night-market-kart/reward.svg)

[Make the best kart racer game](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

# 霓虹夜市卡丁车 Neon Night Market Kart

雨后的夜市刚刚开张，路面还泛着霓虹倒影——8 辆彩色卡丁车在灯笼拱门下发车，
绕着烧烤摊、珍珠奶茶铺和糖葫芦档口跑满 3 圈。漂移蓄力、撞开金色灯笼箱抢道具，
切进西南弯的「近道小巷」抢一个身位，最后冲过棋盘格终点线，拿下夜市冠军。

A complete arcade kart racer in the browser: 8 racers, 3 laps, drift-boost,
item boxes, a shortcut alley and a lantern-arch finish — every pixel drawn
with Canvas code and every sound synthesized with WebAudio. No libraries,
no external fonts, images or network requests.

## 玩法 How to play

- **驾驶**：`W A S D` 或方向键；从发车格第 8 名起步，3 圈决胜负，名次实时计算。
- **漂移**：过弯时按住 `Shift` 或空格漂移蓄力（轮胎烟 + 轨迹），松开喷射加速；
  蓄力条变金时松开收益最大。
- **道具**：撞开路上的金色灯笼箱（`?` 箱）随机获得一种道具，按 `E` 或鼠标点击使用：
  - 🌶 **辣椒加速**：1.7 秒火焰喷射；
  - 🏮 **灯笼护盾**：7 秒护盾，挡下一次肥皂打滑；
  - 🧼 **肥皂滑溜**：在身后放下肥皂陷阱，踩中的对手原地打滑。
- **近道**：西南弯有一条「近道小巷」穿过摊位，切过去能抢身位（小地图虚线标注）。
- **其他**：`P` 暂停，`M` 静音，`R` 把车重置回赛道。冲出赛道会在市场地面上明显减速。
- AI 对手沿赛车线行驶、会漂移和用道具，速度各异并带轻微橡皮筋平衡；
  完赛后有成绩结算面板，可一键再来一局。

HUD 显示圈数（LAP）、名次（POS）、速度表、持有道具、小地图（赛道轮廓 + 各车位置）
和比赛计时。音效包括引擎、拾取、加速、碰撞、倒计时与冲线，全部 WebAudio 合成，
首次按键/点击后启动。

## 运行 Run

任意静态服务器打开 `game/index.html` 即可（ES modules 需要 http(s) 而非 file://）：

```bash
cd game
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000/
```

截图模式（确定性摆位，同一套渲染代码）：`?shot=grid`（发车格）、
`?shot=drift`（弯道漂移）、`?shot=final`（最后一圈冲线）。

## 结构 Structure

- `game/index.html` / `game/style.css` — 页面外壳（1280×720 Canvas）。
- `game/src/track.js` — 赛道样条、检查点进度、摊位/灯笼/近道布局。
- `game/src/karts.js` — 卡丁物理、漂移、AI 驾驶、碰撞、排名。
- `game/src/items.js` — 灯笼道具箱、辣椒/护盾/肥皂。
- `game/src/render.js` — 夜市场景、赛道、卡丁、拱门、粒子（全部代码绘制）。
- `game/src/hud.js` — HUD、小地图、标题/倒计时/结算面板。
- `game/src/audio.js` — WebAudio 合成音效。
- `game/src/main.js` — 状态机、输入、镜头与截图模式。
- `screenshots/` — 3 张实机截图（发车格 / 道具漂移 / 冲线）。
- `main.ts` — Node 22 标准库打包入口：把 `game/` 与 `screenshots/` 复制到
  `MAKEFUN_OUTPUT_DIR`（缺省 `/output`），并用 `vendor/makefun-game.ts` 的
  `buildDossier` 在悬赏 caps 内写出 `dossier.json`。

## License

MIT
