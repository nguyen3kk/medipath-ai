"""Smoke tests in isolated folders. Never change the real progress files."""
from pathlib import Path
import subprocess, sys, shutil
import pytest

def test_sprint(tmp_path):
    root=Path(__file__).resolve().parents[1]
    (tmp_path/'scripts').mkdir()
    path=tmp_path/'scripts/tasks.py'
    shutil.copy(root/'scripts/tasks.py',path)
    tasks=tmp_path/'TASKS.md'
    head=b''.join((root/'TASKS.md').read_bytes().splitlines(keepends=True)[:20])
    tasks.write_bytes(head)
    def run(*args,ok=True):
        result=subprocess.run([sys.executable,str(path),*args],capture_output=True)
        assert (result.returncode==0)==ok,result.stderr
    for tag in ['AI','FE','BE']:
        run('set',f'D1-{tag}-001','TODO','--title','Ví dụ','--priority','P0')
    run('set','D5-FE-001','TODO','--title','test','--priority','P1',ok=False)
    run('set','D1-AI-001','IN_PROGRESS')
    run('set','D1-AI-001','REVIEW',ok=False)
    run('set','D1-AI-001','REVIEW','--evidence','mock')
    run('set','D1-AI-001','DONE',ok=False)
    run('set','D1-AI-001','DONE','--approval','synthetic approval')
    before=tasks.read_bytes()
    run('sync')
    assert tasks.read_bytes()==before and before.startswith(head)
    assert b'33%' in before and all(before.count(id)==1 for id in (b'D1-FE-001',b'D1-AI-001',b'D1-BE-001'))
