import sqlite3
import os

db_path = os.path.join(os.path.dirname(__file__), 'backend/data/visitor.db')
conn = sqlite3.connect(db_path)
c = conn.cursor()

c.execute("SELECT name FROM sqlite_master WHERE type='table'")
tables = [r[0] for r in c.fetchall()]
print('当前表:', tables)

c.execute('PRAGMA table_info(visitor_applications)')
all_cols = [r[1] for r in c.fetchall()]
print(f'当前 visitor_applications 列数: {len(all_cols)}')

new_cols = ['review_result', 'reviewed_by', 'reviewed_by_name', 'reviewed_at',
            'overdue_release_notes', 'conflict_resolved']
old_cols = [c for c in all_cols if c not in new_cols]

print(f'旧列数（模拟）: {len(old_cols)}')
print(f'将移除的新列: {new_cols}')

# 模拟旧库：删掉 material_supplements 表
c.execute('DROP TABLE IF EXISTS material_supplements')

# 重建 visitor_applications 表（只保留旧列）
c.execute('CREATE TABLE visitor_applications_old AS SELECT ' + ', '.join(old_cols) + ' FROM visitor_applications')
c.execute('DROP TABLE visitor_applications')
c.execute('ALTER TABLE visitor_applications_old RENAME TO visitor_applications')

c.execute('PRAGMA table_info(visitor_applications)')
after_cols = [r[1] for r in c.fetchall()]
print(f'模拟后 visitor_applications 列数: {len(after_cols)}')

c.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='material_supplements'")
has_mat = c.fetchone() is not None
print(f'material_supplements 表存在: {has_mat}')

# 验证关键列已被移除
for col in new_cols:
    has = col in after_cols
    print(f'  列 {col}: {has}')

conn.commit()
conn.close()
print('旧库模拟完成')
