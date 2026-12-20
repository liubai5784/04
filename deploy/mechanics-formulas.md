# 力学公式汇总：内容更新接口

入口：`https://warma.net.cn/#mechanics-formulas`。此模块自包含于首页 `index.html`，复用既有的 warma-home-sync 首页同步机制；不需要更改数据库、反向代理、后台或其他站点。

## 更新规则

- 先获取当前最新的 `index.html` 和 blob SHA，保留页面及其他项目内容。
- 仅更新 `<script type="application/json" id="mechanics-data">` 的 JSON 数据块。
- 课程下章节通过稳定的 `id` 定位；除非用户明确调整课程目录，不改章节 ID。
- 只有用户复习对话实际学到的内容才能收录，未确认进度保留 pending。
- 章末总结应按已确认的课件/教材符号、公式、适用条件录入；只更新本次完成的章节，不覆盖其他章节，不虚构学习记录。
- 日期使用北京时间 YYYY-MM-DD。公式字段使用原生 MathML 内部 XML（不外包 math 标签；向量使用箭头形式）。更新进度后同步更新章的 updatedAt 和根 updatedAt。
- 提交到 main 后打开线上页面验证实际更新。首页同步脚本只负责 index.html，不能仅凭 GitHub 提交声称生产站点已更新。

## 数据契约（schemaVersion: 1）

```json
{
  "schemaVersion": 1,
  "updatedAt": null,
  "courses": [
    {
      "id": "fluid",
      "title": "流体力学",
      "textbook": "《流体力学》景思睿等",
      "chapters": [
        {
          "id": "fluid-01",
          "number": 1,
          "title": "流体及其主要物理性质",
          "status": "pending",
          "updatedAt": null,
          "formulas": []
        }
      ]
    }
  ]
}
```

状态：`pending`（待整理）、`studying`（学习中）、`ready`（已收录）。公式列表中的条目结构：

```json
{
  "id": "唯一稳定ID",
  "title": "公式名称",
  "mathml": ["<mrow><mi>ρ</mi><mo>=</mo><mfrac><mi>m</mi><mi>V</mi></mfrac></mrow>"],
  "symbols": "m：质量；V：体积",
  "meaning": "公式的物理意义",
  "conditions": "适用条件",
  "keywords": ["关键词"]
}
```

以上公式仅为接口示例，不代表已经写入某章。前端对 MathML 白名单渲染，拒绝任意 HTML 或脚本。直接在聊天中要求更新指定课程/章节时，由具备仓库权限的维护者按此契约提交，无需向浏览器暴露写入接口或凭据。
