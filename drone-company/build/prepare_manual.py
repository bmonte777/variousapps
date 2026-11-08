#!/usr/bin/env python3
"""Concatenates content/manual and expands blank form rows to eight."""
import re,glob,os
R=os.path.abspath(os.path.dirname(__file__)+'/..')
s=''.join(open(f).read()+'\n' for f in sorted(glob.glob(R+'/content/manual/*.md')))
lines=s.split('\n'); out=[]; i=0
blank=lambda l: re.fullmatch(r'\|( \|)+\s*',l) is not None and l.count('|')>=3
while i<len(lines):
    if blank(lines[i]):
        j=i
        while j<len(lines) and blank(lines[j]): j+=1
        out+=[lines[i]]*8; i=j
    else: out.append(lines[i]); i+=1
open(R+'/build/out/manual.md','w').write('\n'.join(out))
