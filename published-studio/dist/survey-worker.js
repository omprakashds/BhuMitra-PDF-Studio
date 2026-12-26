import {calculateSurvey} from './survey-check.js';
self.onmessage=({data})=>{
 try{self.postMessage({result:calculateSurvey(data)})}
 catch(error){self.postMessage({error:error.message||'Survey check failed.'})}
};
