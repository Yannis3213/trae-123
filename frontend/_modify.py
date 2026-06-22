with open('src/pages/home-page.js', 'r') as f:
    lines = f.readlines()

output = []
i = 0
while i < len(lines):
    line = lines[i]
    
    # 1. 修改全选 checkbox 逻辑
    if "this.selectedIds = this.plans.filter(p => p.status === '待派发' && !p.is_overdue).map(p => p.id)" in line:
        line = line.replace(
            "this.selectedIds = this.plans.filter(p => p.status === '待派发' && !p.is_overdue).map(p => p.id)",
            "this.selectedIds = this.plans.filter(p => p.status === '待派发' && !p.is_overdue && !p.need_correction).map(p => p.id)"
        )
        output.append(line)
        i += 1
        continue
    
    # 2. 修改单行 checkbox disabled 逻辑
    if "?disabled=${p.is_overdue}" in line and "?" not in line.replace("?disabled=${p.is_overdue}", ""):
        line = line.replace("?disabled=${p.is_overdue}", "?disabled=${p.is_overdue || p.need_correction}")
        output.append(line)
        i += 1
        continue
    
    # 3. 在逾期提示后面增加补正中提示
    if '${p.is_overdue ? html`<span title="逾期单据不能批量放行"' in line and "补正中" not in line:
        output.append(line)
        # 检查下一行是否是闭合的反引号
        if i + 1 < len(lines) and lines[i+1].strip().startswith("`"):
            # 在当前行后面插入补正中提示行
            indent = "                                  "
            output.append(f'{indent}${{p.need_correction ? html`<span title="补正中单据不能批量派发" style="color:#999;font-size:11px;margin-left:4px;">补正中</span>` : \'\'}}\n')
        i += 1
        continue
    
    # 4. 修改批量派发按钮旁边的提示文字
    if "注：逾期单据无法整批放行" in line:
        line = line.replace("注：逾期单据无法整批放行", "注：逾期及补正中单据无法整批放行")
        output.append(line)
        i += 1
        continue
    
    output.append(line)
    i += 1

with open('src/pages/home-page.js', 'w') as f:
    f.writelines(output)

print("修改完成")
