const list = (names: string) => names.trim().split(/\s+/)

export type Topic = 'often' | 'talk' | 'office' | 'service' | 'daily' | 'health' | 'play' | 'jobs'
/** Where to look for an action when choosing by hand. `often` repeats a few from the others, and every action is in one of the others. */
export const topics: Record<Topic, string[]> = {
  often: list('explain work talk meet phone pay happy worry idea delivery support search'),
  talk: list(`talk argue handshake comfort refuse high-five hug bow facepalm shrug no ok propose kiss point cheers sign-language
    think doubt wonder idea worry happy angry sad surprise love laugh pray`),
  office: list('explain work meet coffee-work call-note ponder run-paper present whiteboard pair video overtime incident sign notes interview job-interview award teach late leave fired speech'),
  service: list('shop search pay queue wait waiting guide usher compare give delivery unbox support complain refund survey stars atm donate mail face-scan'),
  daily: list(`phone read walk run carry carry-both walk-phone stairs umbrella escalator elevator bus travel cook eat ice-cream sweep laundry wash-hands bath sauna trash
    choose-clothes water sleep lie-phone music newspaper letter draw photo selfie smoke trip baby feed-baby diaper stroller dog pet-dog`),
  health: list('doctor vaccinate cpr cough headache stomachache backache nausea fever mask pregnant crutches wheelchair white-cane walker massage meditate'),
  play: list(`bike lift swim tai-chi ballet hike ski snowboard throw basketball golf climb cartwheel surf row juggle dance fence wrestle skate swing dog-play child-ball
    video-game vr chess puzzle sing guitar drums`),
  jobs: list('teach-class coach judge traffic guard firefight build farm mine repair factory experiment disinfect drive-truck fly-plane haircut'),
}
