import {trial,readChanges,combine} from './isolated.mjs'
await trial(combine(readChanges('fees'),readChanges('slots')),dir=>import(new URL('work/economy/survey.mjs',dir)))
