from django.db import migrations, models


class Migration(migrations.Migration):

    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name='User',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('username', models.CharField(max_length=50, unique=True)),
                ('real_name', models.CharField(max_length=50)),
                ('role', models.CharField(max_length=30)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'db_table': 'sys_user',
            },
        ),
        migrations.CreateModel(
            name='ScheduleRecord',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('record_no', models.CharField(max_length=32, unique=True)),
                ('store_name', models.CharField(max_length=100)),
                ('schedule_month', models.CharField(max_length=7)),
                ('shift_count', models.IntegerField(default=0)),
                ('shift_evidence', models.TextField(blank=True, default='')),
                ('attendance_count', models.IntegerField(default=0)),
                ('attendance_evidence', models.TextField(blank=True, default='')),
                ('status', models.CharField(default='draft', max_length=20)),
                ('version', models.IntegerField(default=1)),
                ('created_by', models.CharField(max_length=50)),
                ('created_by_name', models.CharField(max_length=50)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('current_handler', models.CharField(blank=True, default='', max_length=50)),
                ('current_handler_name', models.CharField(blank=True, default='', max_length=50)),
                ('deadline', models.DateTimeField(blank=True, null=True)),
                ('last_opinion', models.TextField(blank=True, default='')),
                ('last_operator', models.CharField(blank=True, default='', max_length=50)),
                ('last_operator_name', models.CharField(blank=True, default='', max_length=50)),
                ('updated_at', models.DateTimeField(auto_now=True)),
            ],
            options={
                'db_table': 'schedule_record',
                'ordering': ['-created_at'],
            },
        ),
        migrations.CreateModel(
            name='Attachment',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('file_name', models.CharField(max_length=200)),
                ('file_type', models.CharField(max_length=50)),
                ('file_url', models.CharField(max_length=500)),
                ('uploaded_by', models.CharField(max_length=50)),
                ('uploaded_by_name', models.CharField(max_length=50)),
                ('uploaded_at', models.DateTimeField(auto_now_add=True)),
                ('category', models.CharField(default='general', max_length=30)),
                ('record', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='attachments', to='app.schedulerecord')),
            ],
            options={
                'db_table': 'attachment',
                'ordering': ['-uploaded_at'],
            },
        ),
        migrations.CreateModel(
            name='ProcessingRecord',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('action', models.CharField(max_length=50)),
                ('action_name', models.CharField(max_length=50)),
                ('operator', models.CharField(max_length=50)),
                ('operator_name', models.CharField(max_length=50)),
                ('operator_role', models.CharField(max_length=30)),
                ('operator_role_name', models.CharField(max_length=50)),
                ('from_status', models.CharField(blank=True, default='', max_length=20)),
                ('to_status', models.CharField(blank=True, default='', max_length=20)),
                ('opinion', models.TextField(blank=True, default='')),
                ('remark', models.TextField(blank=True, default='')),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('record', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='processing_records', to='app.schedulerecord')),
            ],
            options={
                'db_table': 'processing_record',
                'ordering': ['-created_at'],
            },
        ),
        migrations.CreateModel(
            name='AuditNote',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('note_type', models.CharField(max_length=30)),
                ('content', models.TextField()),
                ('operator', models.CharField(max_length=50)),
                ('operator_name', models.CharField(max_length=50)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('record', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='audit_notes', to='app.schedulerecord')),
            ],
            options={
                'db_table': 'audit_note',
                'ordering': ['-created_at'],
            },
        ),
        migrations.CreateModel(
            name='ExceptionReason',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('reason_type', models.CharField(max_length=50)),
                ('reason', models.TextField()),
                ('reported_by', models.CharField(max_length=50)),
                ('reported_by_name', models.CharField(max_length=50)),
                ('is_resolved', models.BooleanField(default=False)),
                ('resolved_at', models.DateTimeField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('record', models.ForeignKey(on_delete=models.deletion.CASCADE, related_name='exception_reasons', to='app.schedulerecord')),
            ],
            options={
                'db_table': 'exception_reason',
                'ordering': ['-created_at'],
            },
        ),
    ]
