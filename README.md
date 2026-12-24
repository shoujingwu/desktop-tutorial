# 潮汐画室 · Tidal Atelier

> 把光，揉进水面。

一片会发光的交互式水面：划过指尖，落下涟漪；掷一颗流星，或者让细雨与晚风替你作画。  
零依赖、无需构建，所有图形与声音都在浏览器里实时生成。

**在线体验：** [shoujingwu.github.io/desktop-tutorial](https://shoujingwu.github.io/desktop-tutorial/)  
**GitHub 仓库：** [shoujingwu/desktop-tutorial](https://github.com/shoujingwu/desktop-tutorial)

![潮汐画室桌面预览](assets/preview.png)

<details>
<summary>更多预览：琥珀水色 / 手机</summary>

![琥珀水色预览](assets/preview-amber.png)

<img src="assets/preview-mobile.png" alt="手机竖屏预览" width="330">

</details>

## 立即体验

### 方式一：单文件离线版（推荐发给手机）

把 [Tidal-Atelier.html](Tidal-Atelier.html) 这一个文件发给手机或拷到 U 盘即可。CSS、JavaScript 已全部内联，没有相对资源依赖，也没有外链请求（约 147 KB）。

- **Android + Edge**：把文件保存到「下载」→ 在文件管理里找到它 → 打开方式选 Edge。不要用微信 / QQ 的内置文件预览直接运行。
- **iPhone / iPad**：系统「文件」App 的快速预览不会完整运行这类脚本，建议使用下面的 GitHub Pages 链接，再添加到主屏幕。
- **电脑**：直接双击。
- 单文件就是完整版：WebGL 2、触控、三套水色、生成式声音都在；声音仍需点击右上角开启。

修改源码后重新生成单文件：

```powershell
python tools/build_standalone.py
```

### 方式二：GitHub Pages（已上线，随时随地一个链接点开）

这个仓库已经发布到 GitHub Pages：<https://shoujingwu.github.io/desktop-tutorial/> 。下面保留从零发布到其他仓库的步骤，供备份或迁移时参考。

仓库里的 [index.html](index.html) 和 `css/`、`js/`、`assets/` 已经按 GitHub Pages 的要求组织好，零构建、不需要 Actions。最简单的网页上传流程：

1. 在 GitHub 新建一个 **Public** 仓库，例如 `tidal-atelier`。
2. 在仓库首页选择 **Add file → Upload files**，把本项目根目录里的 `index.html`、`css/`、`js/`、`assets/`、`README.md` 和 `.nojekyll` 一起拖进去，提交到 `main`。用 Edge 拖文件夹可以保留目录结构；`.nojekyll` 是可选的，不上传也能用。
3. 进入仓库 **Settings → Pages → Build and deployment**：Source 选择 **Deploy from a branch**，Branch 选择 **main**、目录选 **/(root)**，保存。
4. 等 1–3 分钟刷新 Pages 设置页，访问下面的地址。仓库名就是链接的最后一段，例如仓库叫 `tidal-atelier` 时：

   `https://<你的用户名>.github.io/tidal-atelier/`

5. 用手机 Edge 打开这个链接；Android Edge 菜单里选择「添加到主屏幕 / 添加到手机」，以后像 App 一样点开。

如果电脑上安装了 Git，也可以在项目目录执行：

```powershell
git init
git add .
git commit -m "Launch Tidal Atelier"
git branch -M main
git remote add origin https://github.com/<你的用户名>/tidal-atelier.git
git push -u origin main
```

然后再完成上面的第 3 步开启 Pages。免费账户的 Pages 通常要求仓库为 **Public**，所以不要把私人文件放进这个仓库。

### 方式三：本机运行 / 同一 Wi-Fi 给手机访问

电脑直接双击 [index.html](index.html) 即可。或者在项目目录执行：

```powershell
python -m http.server 8765 --bind 0.0.0.0
```

电脑本机访问 `http://127.0.0.1:8765/`；手机与电脑在同一 Wi-Fi 时，用 `ipconfig` 查到电脑的 IPv4 地址后，在手机 Edge 访问 `http://<电脑IP>:8765/`。首次启动需要允许 Windows 防火墙的「专用网络」访问。

建议使用开启硬件加速的新版 Chrome、Edge、Firefox 或 Safari。水面需要 WebGL 2 和半浮点渲染目标；如果设备不支持，页面会显示一张说明卡片，而不是白屏。

## 可以怎么玩

| 玩法 | 操作 |
| --- | --- |
| **指尖** | 鼠标掠过水面带起细碎尾迹，轻点落下一滴完整的涟漪；按住拖动即可连续划出潮线。触屏上轻触、按住拖动同样有效。 |
| **星陨** | 切到「星陨」后点击水面。一颗带尾焰与星屑的流星会从右上空落下，在落点砸出多重光环、短暂的暖色闪光与一圈扩散的冲击波。 |
| **细雨** | 打开后雨丝会持续落下，每一滴都带起自己的小涟漪；关掉后余雨会自然落尽。 |
| **晚风** | 从左侧吹来宽而缓的涌浪，一路向东。可以和细雨、星陨叠加。 |
| **水色** | 月汐 / 琥珀 / 极光三套完整的水下光谱，色调、焦散、水面高光、粒子与界面强调色会一起过渡。 |
| **水纹调律** | 「张力」决定涟漪跑得多快，「余韵」决定余波停留多久，「折射」决定水波把水下光影扭曲得多厉害。 |
| **声音** | 右上角打开。D 大调五声音阶的钟磬音随落滴位置改变音高（越靠右越清亮），星陨带来更低沉的和弦、次低频与气声；另有一层很轻的潮汐底噪。 |

小彩蛋：安静一会儿，水面会自己轻轻落下一滴，像在呼吸。你的水色与三根滑杆会保存在本机，下次打开还在；声音默认关闭，需要一次点击才能唤醒。

### 键盘快捷键

| 按键 | 动作 |
| --- | --- |
| `1` | 指尖 |
| `2` | 星陨 |
| `3` | 细雨 开 / 关 |
| `4` | 晚风 开 / 关 |
| `R` | 随机落下一滴 |
| `P` | 切换水色 |
| `A` | 声音 开 / 关 |
| `F` | 全屏 |
| `H` 或 `?` | 玩法说明 |
| `Esc` | 关闭说明或收起调律面板 |

## 实现笔记

### 1. 真正在求解的二维波场

[js/water.js](js/water.js) 用 WebGL 2 在两张 `RGBA16F` 纹理之间交替推演二维波动方程：

`hₙ₊₁ = 2hₙ − hₙ₋₁ + c²∇²hₙ − γ(hₙ − hₙ₋₁) + impulse`

- 模拟网格随视口缩放，桌面端最大边约 1040 格，窄屏最大边约 700 格；固定 60 Hz 物理步进，与屏幕刷新率解耦。
- 一次点击不是单个高斯点，而是「主峰 + 浅坑 + 外肩」三个位移脉冲叠加；这种多极扰动会留下数道同心波纹，而不是一个孤零零的鼓包。
- 位移会同时写入两个时间层，避免波动方程零频模态产生「整池水位持续上浮」的漂移。
- 四周有一条很窄的吸收带，让边界温和地收掉外溢的波，同时保留一点自然回弹。
- 参数范围保证 CFL 稳定条件，滑杆拉到 0 或 100、叠加大量落滴与星陨时也不会出现 NaN 或发散（已在浏览器中做极值压力测试）。

### 2. 把高度场画成发光水面

显示着色器从双线性高度采样里还原表面斜率与法线，再分几层叠加：

- **折射焦散**：四轮迭代的干涉光网随波面斜率偏移，涟漪会把水下光纹像透镜一样推弯。大尺度的第二层焦散与缓慢的域扭曲让它持续流动。
- **水润高光与掠射辉光**：半角高光、菲涅尔边缘与波峰暖色；高光受 `uRefraction` 与时间共同影响。
- **浪尖细沫**：不使用静态贴图，而是从实时斜率生成，只出现在最陡的波前上，再用一层缓慢移动的二维噪声打散。
- **水下浮游光点**：9 邻域哈希生成约一百多个漂移微光，像细小浮游生物，也像沉在水里的星尘。
- **「灯月」**：右上方一团柔和的次表面光，边缘会被波纹斜率推动，因此从涟漪上看过去，它的轮廓会跟着弯折。它没有硬边圆盘，只是一团会折射的亮处。
- **收尾**：指数色调映射、轻微动态颗粒与镜头式暗角。三种水色各有一套完整的深水 / 中层 / 焦散 / 浪峰 / 辉光 / 强调色。

### 3. Canvas 2D 光效层

[js/app.js](js/app.js) 在 WebGL 画布之上叠了一张 2D Canvas，负责所有「本来会消失得太快」的东西：水滴飞溅、星屑、四角星、弧形拖尾、流星路径、雨丝、冲击波环，以及落点等待的小准星。它采用加色混合（`lighter`），因此粒子像光而不是贴纸。

### 4. 没有音频文件的生成式声音

[js/audio.js](js/audio.js) 只用 Web Audio API 合成：

- 钟磬音由 4 个略微失谐的正弦泛音组成，指数衰减包络，按落点横坐标在 D 大调五声音阶中选音，并做左右声像定位。
- 卷积混响的脉冲响应由指数衰减白噪声实时生成，不用任何外部音频文件。
- 常驻底噪是 5 个低频正弦（D / A / D 倍频）经低通与慢速滤波扫频，再叠一层带通白噪声「潮汐」。
- 星陨会播放三音开放和弦、一个下滑的次低频，以及两次不同亮度的噪声气声，最后经过动态压缩器收尾。
- 连续拖动、细雨与自动落滴都会限流触发，不会把声音堆成噪音墙。

### 5. 交互与可访问性

- 所有控件都是原生按钮 / 范围输入 / `dialog`，有可见的键盘焦点环、`aria-pressed`、`aria-expanded`、`aria-describedby`；说明弹窗由 `showModal()` 管理焦点。
- 支持鼠标、触屏与手写笔 Pointer Events；触屏上通过 `setPointerCapture` 保证按住拖出画布也连续。水面设置 `touch-action: none`，不会被浏览器手势打断。
- 窄屏下把调律面板折叠为底部滑层；工具栏与调色卡重新排布，320 px 宽度也不会溢出。横屏手机有专门的高度压缩布局。
- 当系统开启 `prefers-reduced-motion` 时，页面会停用 CSS 循环动画、自动落滴和水面自呼吸，只保留用户主动触发的波纹。
- 记住水色与滑杆偏好（`localStorage` 键：`tidal-atelier-prefs-v1`），清理站点数据即可重置。

## 文件结构

```
.
├── index.html              # 语义化页面、SVG 图标、说明弹窗、加载幕
├── Tidal-Atelier.html      # 单文件离线版（由下方脚本生成，可直接发给手机）
├── .nojekyll               # 让 GitHub Pages 跳过 Jekyll 处理
├── css/
│   └── style.css           # 玻璃质感界面、响应式、动效与降级规则
├── js/
│   ├── water.js            # WebGL2 波动方程求解 + 水面显示着色器
│   ├── audio.js            # Web Audio 生成式配乐与音效
│   └── app.js              # 输入、天气、流星、粒子、界面与偏好
├── tools/
│   └── build_standalone.py # 把样式与脚本内联为一个 HTML 文件
├── assets/
│   ├── preview.png         # 桌面预览（月汐）
│   ├── preview-amber.png   # 桌面预览（琥珀）
│   └── preview-mobile.png  # 手机竖屏预览
└── README.md
```

## 在控制台里继续玩

页面在 `window.tidal` 上留了一个很小的现场调参接口，方便在 DevTools 里继续实验：

```js
tidal.meteor()                                  // 在右下方随机位置掷一颗流星
tidal.setPalette('aurora')                      // 平滑切到「极光」
tidal.setTool('meteor')                         // 切到星陨指针
tidal.drop(900, 420, { radius: 12, strength: .9 }) // 直接注入一次位移脉冲
tidal.state.energy                              // 当前水面能量
```

## 浏览器支持与边界

- 需要 WebGL 2 与可渲染的半浮点纹理（`EXT_color_buffer_float` 或 `EXT_color_buffer_half_float` 之一）。建议开启浏览器硬件加速。
- 声音依赖 Web Audio API，且必须由一次点击 / 触摸 / 按键唤醒；没有音频设备或自动播放被拦截时，只影响声音，不影响水面。
- 全屏、文件打开方式在部分内嵌预览环境或 iOS 上可能受限；界面会给出提示。
- 极低端显卡上若帧率不足，水面仍可运行，只是会呈现更慢的波速感。显示缓冲的 DPR 已封顶在 1.5，避免高分辨率屏幕无谓消耗。

---

为安静的时刻而作 · Tidal Atelier · 2026
