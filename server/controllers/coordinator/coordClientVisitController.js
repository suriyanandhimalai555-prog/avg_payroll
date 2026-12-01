import { clientVisitHandlers } from '../clientVisitController.js';

export const {
    create: createCoordinatorClientVisit,
    list: getClientVisitsByCoordinator,
    update: updateCoordinatorClientVisit,
    remove: deleteCoordinatorClientVisit,
    photo: getCoordinatorClientVisitAttachment
} = clientVisitHandlers('coordinator');
