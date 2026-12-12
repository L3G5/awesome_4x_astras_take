// Each group closes its preview before the next opens the same port.
for(const suite of ['encounter','keyboard','repeats','phone','replace','summary'])await import('./'+suite+'.mjs')
