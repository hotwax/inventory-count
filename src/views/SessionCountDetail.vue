<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/tabs/count" data-testid="session-detail-back-btn"></ion-back-button>
        </ion-buttons>
        <ion-title data-testid="session-detail-page-title">{{ translate("Session Count Detail") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button @click="router.push(`/count-progress-review/${props.workEffortId}`)" :aria-label="translate('Track progress')" data-testid="session-detail-track-progress-btn">
            <ion-icon slot="icon-only" :icon="statsChartOutline"></ion-icon>
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content ref="pageRef" data-testid="session-detail-content">
      <ion-item v-if="sessionLoadFailed" lines="full" data-testid="session-detail-load-error">
        <ion-label>{{ translate("This session could not be loaded.") }}</ion-label>
        <ion-button slot="end" fill="outline" data-testid="session-detail-retry-btn" @click="retrySessionLoad">
          {{ translate("Retry") }}
        </ion-button>
      </ion-item>
        <div v-if="isLoadingItems" class="loading-overlay" data-testid="session-detail-loading">
          <ProgressBar :total-items="totalItems" :loaded-items="loadedItems" data-testid="session-detail-progress-bar" />
        </div>
      <main v-else data-testid="session-detail-main">
        <!-- Left Panel -->
        <div class="count-events" data-testid="session-detail-events-panel">
          <ion-item class="scan" data-testid="session-detail-scan-item">
            <ion-label position="stacked" data-testid="session-detail-barcode-label">{{ barcodeIdentifierDescription }}</ion-label>
            <ion-input ref="barcodeInput" v-model="scannedValue" placeholder="Scan a barcode" @keyup.enter="handleScan" @click="clearSearchResults"
              @ionFocus="handleScannerFocus" @ionBlur="handleScannerBlur" :disabled="!isSessionMutable" data-testid="session-detail-scan-input"></ion-input>
          </ion-item>
          <ion-button expand="block" :color="scannerButtonColor" class="focus ion-margin-top ion-margin-horizontal" @click="handleStartOrFocus" :disabled="scannerButtonDisabled" data-testid="session-detail-scanner-btn">

            <ion-icon slot="start" :icon="barcodeOutline"></ion-icon>
            {{ scannerButtonLabel }}
          </ion-button>

          <ion-item v-if="!events.length" lines="none" class="empty ion-margin-top" data-testid="session-detail-empty-events">
            <ion-label>
              {{ translate("Items you scan or count will show on this list. Focus your scanner on the input field to begin.") }}
            </ion-label>
          </ion-item>

          <div class="events" data-testid="session-detail-events-list">
          <DynamicScroller :items="events" key-field="id" :buffer="60" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-events-scroller">
            <template v-slot="{ item, index, active }">
              <DynamicScrollerItem :item="item" :index="index" :active="active">
                <ion-item :data-testid="'session-detail-event-item-' + item.id">
                  <div slot="start" class="img-preview">
                    <ion-thumbnail @click="openImagePreview(item.product?.mainImageUrl)" data-testid="session-detail-event-thumbnail">
                      <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl"/>
                    </ion-thumbnail>
                      <ion-badge class="qty-badge" color="medium" data-testid="session-detail-event-qty">
                        {{ item.quantity }}
                      </ion-badge>
                  </div>
                  <ion-label data-testid="session-detail-event-label">
                    {{ item.scannedValue }}
                    <p class="clickable-time" @click="showTime(item.createdAt)" data-testid="session-detail-event-time">{{ timeAgo(item.createdAt) }}</p>
                  </ion-label>
                  <ion-badge slot="end" v-if="item.aggApplied === 0" class="unagg-badge" color="primary" data-testid="session-detail-event-unagg-badge">
                    {{ translate('unaggregated') }}
                  </ion-badge>
                  <ion-button v-if="item.aggApplied === 1 && !negatedScanEventIds.has(item.id) && item.quantity > 0" fill="clear" color="medium" slot="end" :id="`scan-event-action-${item.id}`" @click="openScanActionMenu(item)" data-testid="session-detail-event-actions-btn">
                    <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
                  </ion-button>  
                </ion-item>
              </DynamicScrollerItem>
            </template>
          </DynamicScroller>
          <ion-popover :is-open="showScanAction" :trigger="popoverTrigger" @didDismiss="showScanAction = false" show-backdrop="false">
            <ion-content>
              <ion-item lines="none" button @click="confirmRemoveScan(selectedScan)">
                <ion-label color="danger">{{ translate("Remove") }}</ion-label>
              </ion-item>
            </ion-content>
          </ion-popover>
          </div>

          <ion-card class="add-hand-counted" :disabled="!isSessionMutable" button
            @click="router.push(`/add-hand-counted/${props.workEffortId}/${props.inventoryCountImportId}/${props.inventoryCountTypeId}`)" data-testid="session-detail-add-hand-counted-card">
            <ion-item lines="none">
              <ion-label class="ion-text-nowrap" data-testid="session-detail-add-hand-counted-label">{{ translate("Add hand-counted items") }}</ion-label>
              <ion-icon slot="end" :icon="addOutline"></ion-icon>
            </ion-item>
          </ion-card>
        </div>

        <!-- Right Panel -->
        <div ref="countDashboard" class="count-dashboard">
          <div class="header ion-padding" data-testid="session-detail-dashboard-header">
            <ion-item lines="none">
              <ion-label>
                <p class="overline" data-testid="session-detail-count-type">{{ countTypeLabel }}</p>
                <h1 data-testid="session-detail-session-name">{{ inventoryCountImport?.countImportName || 'Untitled session' }} {{ inventoryCountImport?.facilityAreaId }}</h1>
                <p v-if="inventoryCountImport?.uploadedByUserLogin" data-testid="session-detail-created-by">{{ translate("Created by") }} {{ inventoryCountImport.uploadedByUserLogin }}</p>
              </ion-label>
            </ion-item>

            <!-- When session is SUBMITTED: show only Re-open button -->
            <template v-if="inventoryCountImport?.statusId === 'SESSION_SUBMITTED'">
              <ion-button color="warning" fill="outline" @click="reopen" :disabled="!isSessionReady" data-testid="session-detail-reopen-btn">
                <ion-icon slot="start" :icon="pencilOutline"></ion-icon>
                {{ translate("Re-open session") }}
              </ion-button>
            </template>

            <!-- When session is VOIDED: all buttons disabled -->
            <template v-else-if="inventoryCountImport?.statusId === 'SESSION_VOIDED'">
              <ion-badge color="warning" data-testid="session-detail-discarded-badge">
                {{ translate("Session discarded") }}
              </ion-badge>
            </template>

            <!-- Default: show Edit / Discard / Submit -->
            <template v-else>
              <div class="actions" data-testid="session-detail-actions">
                <ion-button color="medium" fill="outline" @click="openEditSessionModal" :disabled="!isSessionReady || sessionLocked" data-testid="session-detail-edit-btn">
                  <ion-icon slot="start" :icon="pencilOutline"></ion-icon>
                  {{ translate("Edit") }}
                </ion-button>
                <ion-button color="warning" fill="outline" @click="showDiscardAlert = true" :disabled="!isSessionReady || sessionLocked" data-testid="session-detail-discard-btn">
                  <ion-icon slot="start" :icon="exitOutline"></ion-icon>
                  {{ translate("Discard") }}
                </ion-button>
                <ion-button v-if="isSessionInProgress" color="success" fill="outline" @click="showSubmitAlert = true" :disabled="!isSessionReady || sessionLocked || isSubmitting" data-testid="session-detail-submit-btn">
                  <ion-icon slot="start" :icon="checkmarkDoneOutline"></ion-icon>
                  {{ translate("Submit") }}
                </ion-button>
                <ion-item lines="none" v-if="timeLeft">
                  <ion-label slot="end" :color="timerColor" data-testid="session-detail-timer">
                    {{ timeLeft }}
                  </ion-label>
                </ion-item>
              </div>
            </template>
          </div>

          <div class="statistics ion-padding">
            <!-- Last Scanned Product Card -->
            <ion-card v-if="lastScannedEvent" data-testid="session-detail-last-scanned-card">
              <ion-item lines="none">
                <ion-label class="overline">{{ translate("Current Product") }}</ion-label>
              </ion-item>
              <ion-item lines="none">
                <ion-thumbnail slot="start">
                  <Image :src="lastScannedEvent.product?.mainImageUrl || defaultImage" :key="lastScannedEvent.product?.mainImageUrl" data-testid="session-detail-last-scanned-img"/>
                </ion-thumbnail>
                <ion-label data-testid="session-detail-last-scanned-label">
                  <template v-if="lastScannedEvent.product">
                    <h2 data-testid="session-detail-last-scanned-primary-id">{{ useProductMaster().primaryId(lastScannedEvent.product) }}</h2>
                    <p data-testid="session-detail-last-scanned-secondary-id">{{ useProductMaster().secondaryId(lastScannedEvent.product) }}</p>
                  </template>
                  <template v-else>
                    <h2 data-testid="session-detail-last-scanned-value">{{ lastScannedEvent.scannedValue }}</h2>
                    <p>{{ translate("Identifying product...") }}</p>
                  </template>
                </ion-label>
              </ion-item>
              
              <ion-item lines="none">
                <ion-label>
                  <p data-testid="session-detail-last-updated">{{ translate("Last updated") }} {{ timeAgo(lastScannedEvent.createdAt) }}</p>
                </ion-label>
              </ion-item>

              <ion-item lines="none">
                <ion-label>{{ translate("Units") }}</ion-label>
                <ion-label slot="end" data-testid="session-detail-last-scanned-units">{{ lastScannedProductTotal }}</ion-label>
              </ion-item>
            </ion-card>

            <ion-card class="desktop-statistics-card" data-testid="session-detail-stats-products-card">
              <ion-card-header>
                <ion-card-title class="overline">{{ translate("Products counted") }}</ion-card-title>
              </ion-card-header>
              <ion-card-content>
                <p class="big-number" data-testid="session-detail-stats-products">{{ stats.productsCounted }}</p>
              </ion-card-content>
              <ion-list lines="none">
                <ion-item>
                  <ion-label>{{ translate("Pending match scans") }}</ion-label>
                  <p slot="end" data-testid="session-detail-stats-pending-match">{{events.filter((event: any) => event.aggApplied === 0).length}}</p>
                </ion-item>
                <ion-item>
                  <ion-label>{{ translate("Unmatched scans") }}</ion-label>
                  <p slot="end" data-testid="session-detail-stats-unmatched">{{ stats.unmatched }}</p>
                </ion-item>
              </ion-list>
            </ion-card>

            <ion-card class="desktop-statistics-card" data-testid="session-detail-stats-units-card">
              <ion-card-header>
                <ion-card-title class="overline">{{ translate("Units counted") }}</ion-card-title>
              </ion-card-header>
              <ion-card-content>
                <p class="big-number" data-testid="session-detail-stats-units">{{ stats.totalUnits }}</p>
              </ion-card-content>
            </ion-card>

            <ion-card class="mobile-statistics-card" data-testid="session-detail-mobile-stats-card">
              <ion-card-header>
                <ion-card-subtitle>{{ translate("Units counted") }}</ion-card-subtitle>
                <ion-card-title data-testid="session-detail-mobile-stats-units">{{ stats.totalUnits }}</ion-card-title>
              </ion-card-header>
              <ion-list lines="none">
                <ion-item>
                  <ion-label>{{ translate("Products counted") }}</ion-label>
                  <ion-note slot="end" data-testid="session-detail-mobile-stats-products">{{ stats.productsCounted }}</ion-note>
                </ion-item>
                <ion-item>
                  <ion-label>{{ translate("Pending match scans") }}</ion-label>
                  <ion-note slot="end" data-testid="session-detail-mobile-stats-pending-match">{{events.filter((event: any) => event.aggApplied === 0).length}}</ion-note>
                </ion-item>
                <ion-item>
                  <ion-label>{{ translate("Unmatched scans") }}</ion-label>
                  <ion-note slot="end" data-testid="session-detail-mobile-stats-unmatched">{{ stats.unmatched }}</ion-note>
                </ion-item>
              </ion-list>
            </ion-card>
          </div>

          <ion-segment v-model="selectedSegment" @click="scrollToSegmentContent" data-testid="session-detail-segment">
            <ion-segment-button v-if="isDirected" value="uncounted" data-testid="session-detail-segment-uncounted-btn">
              <ion-icon class="segment-mobile-icon" :icon="hourglassOutline" aria-hidden="true" />
              <ion-label>
                <span class="segment-desktop-label">{{ translate("Uncounted", { uncountedItemsLength: uncountedItems.length } ) }}</span>
                <span class="segment-mobile-count" aria-hidden="true">{{ uncountedItems.length }}</span>
              </ion-label>
            </ion-segment-button>
            <ion-segment-button v-if="isDirected" value="undirected" data-testid="session-detail-segment-undirected-btn">
              <ion-icon class="segment-mobile-icon" :icon="gitBranchOutline" aria-hidden="true" />
              <ion-label>
                <span class="segment-desktop-label">{{ translate("UndirectedWithCount", { undirectedItemsLength: undirectedItems.length } ) }}</span>
                <span class="segment-mobile-count" aria-hidden="true">{{ undirectedItems.length }}</span>
              </ion-label>
            </ion-segment-button>
            <ion-segment-button value="unmatched" data-testid="session-detail-segment-unmatched-btn">
              <ion-icon class="segment-mobile-icon" :icon="helpCircleOutline" aria-hidden="true" />
              <ion-label>
                <span class="segment-desktop-label">{{ translate("Unmatched", { unmatchedItemsLength: unmatchedItems.length } ) }}</span>
                <span class="segment-mobile-count" aria-hidden="true">{{ unmatchedItems.length }}</span>
              </ion-label>
            </ion-segment-button>
            <ion-segment-button value="counted" data-testid="session-detail-segment-counted-btn">
              <ion-icon class="segment-mobile-icon" :icon="checkmarkCircleOutline" aria-hidden="true" />
              <ion-label>
                <span class="segment-desktop-label">{{ translate("Counted", { countedItemsLength: countedItems.length } ) }}</span>
                <span class="segment-mobile-count" aria-hidden="true">{{ countedItems.length }}</span>
              </ion-label>
            </ion-segment-button>
          </ion-segment>

          <ion-segment-view>
            <!-- Uncounted -->
            <ion-segment-content v-if="isDirected && selectedSegment === 'uncounted'" class="cards" data-testid="session-detail-uncounted-content">
              <div class="search">
                <ion-searchbar v-model="searchKeyword" placeholder="Search product..." @ionInput="handleIndexedDBSearch" data-testid="session-detail-uncounted-search-input"/>
                <ion-item lines="none" data-testid="session-detail-uncounted-sort-item">
                  <ion-icon slot="start" :icon="swapVerticalOutline" />
                  <ion-select :label="translate('Sort by')" label-placement="start" :value="sessionSort" interface="popover" @ionChange="updateSessionSort($event.detail.value)">
                    <ion-select-option value="assigned">{{ translate('Assigned order') }}</ion-select-option>
                    <ion-select-option value="alphabetic">{{ translate('Alphabetical') }}</ion-select-option>
                    <ion-select-option value="lastUpdated">{{ translate('Last updated') }}</ion-select-option>
                  </ion-select>
                </ion-item>
              </div>
              <template v-if="filteredItems.length">
                <DynamicScroller :items="filteredItems" key-field="uuid" :buffer="30" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-uncounted-filtered-scroller">
                  <template v-slot="{ item, index, active }">
                    <DynamicScrollerItem :item="item" :index="index" :active="active">
                      <ion-item button :disabled="!isSessionMutable" :data-testid="'session-detail-uncounted-filtered-item-' + item.uuid" @click="openPendingItemCountSheet(item)">
                        <ion-thumbnail slot="start">
                          <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-uncounted-filtered-item-img"/>
                        </ion-thumbnail>
                        <ion-label data-testid="session-detail-uncounted-filtered-item-label">
                          <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                          <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                          <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                        </ion-label>
                        <ion-note v-if="showQoh" slot="end" data-testid="session-detail-uncounted-filtered-item-qoh">
                          {{ item.inventory?.quantityOnHandTotal }} {{ translate('Units') }}
                        </ion-note>
                      </ion-item>
                    </DynamicScrollerItem>
                  </template>
                </DynamicScroller>
              </template>

              <template v-else-if="searchKeyword && !filteredItems.length">
                <div class="empty-state ion-padding">
                  <ion-label>{{ translate("No products found") }}</ion-label>
                </div>
              </template>

              <template v-else>
                <DynamicScroller :items="uncountedItems" key-field="uuid" :buffer="60" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-uncounted-scroller">
                  <template v-slot="{ item, index, active }">
                    <DynamicScrollerItem :item="item" :index="index" :active="active">
                      <ion-item button :disabled="!isSessionMutable" :data-testid="'session-detail-uncounted-item-' + item.uuid" @click="openPendingItemCountSheet(item)">
                        <ion-thumbnail slot="start">
                          <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-uncounted-item-img"/>
                        </ion-thumbnail>
                        <ion-label data-testid="session-detail-uncounted-item-label">
                          <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                          <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                          <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                        </ion-label>
                        <ion-note slot="end" v-if="showQoh" data-testid="session-detail-uncounted-item-qoh">{{ item.inventory?.quantityOnHandTotal }} {{ translate('Units') }}</ion-note>
                      </ion-item>
                    </DynamicScrollerItem>
                  </template>
                </DynamicScroller>
              </template>
            </ion-segment-content>

            <!-- Undirected -->
            <ion-segment-content v-if="isDirected && selectedSegment === 'undirected'" class="cards" data-testid="session-detail-undirected-content">
              <template v-if="undirectedItems.length === 0">
                <div class="empty-state ion-padding ion-text-center" data-testid="session-detail-undirected-empty">
                  <ion-label>
                    <h2 class="ion-margin-bottom">{{ translate("No undirected items") }}</h2>
                    <p>{{ translate("Undirected items are products you counted but were not instructed to count in this session. Don't worry about them during counting - you'll have a chance to discard them when reviewing and completing this count.") }}</p>
                  </ion-label>
                </div>
              </template>
              <template v-else>
                <ion-card class="info-card ion-margin-bottom" data-testid="session-detail-undirected-info">
                  <ion-card-content>
                    <p class="ion-text-wrap">{{ translate("If these items were not intended to be counted in this session, you can discard them on the review and complete page.") }}</p>
                  </ion-card-content>
                </ion-card>
                <div class="search">
                  <ion-searchbar v-model="searchKeyword" placeholder="Search product..." @ionInput="handleIndexedDBSearch" data-testid="session-detail-undirected-search-input"/>
                  <ion-item lines="none" data-testid="session-detail-undirected-sort-item">
                    <ion-icon slot="start" :icon="swapVerticalOutline" />
                    <ion-select :label="translate('Sort by')" label-placement="start" :value="sessionSort" interface="popover" @ionChange="updateSessionSort($event.detail.value)">
                      <ion-select-option value="assigned">{{ translate('Assigned order') }}</ion-select-option>
                      <ion-select-option value="alphabetic">{{ translate('Alphabetical') }}</ion-select-option>
                      <ion-select-option value="lastUpdated">{{ translate('Last updated') }}</ion-select-option>
                    </ion-select>
                  </ion-item>
                </div>
                <template v-if="filteredItems.length">
                  <ion-item class="flat-list-item" v-for="item in filteredItems" :key="item.uuid" :data-testid="'session-detail-undirected-filtered-item-' + item.uuid">
                    <ion-thumbnail slot="start">
                      <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-undirected-filtered-item-img"/>
                    </ion-thumbnail>
                    <ion-label data-testid="session-detail-undirected-filtered-item-label">
                      <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                      <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                      <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                    </ion-label>
                    <ion-note slot="end" data-testid="session-detail-undirected-filtered-item-qty">{{ item.quantity }} {{ translate('Units') }}</ion-note>
                  </ion-item>
                </template>

                <template v-else-if="searchKeyword && !filteredItems.length">
                  <div class="empty-state ion-padding ion-text-center" data-testid="session-detail-undirected-not-found">
                    <ion-label>{{ translate("No products found for") }} {{ searchKeyword }}</ion-label>
                  </div>
                </template>

                <template v-else>
                  <ion-item class="flat-list-item" v-for="item in undirectedItems" :key="item.uuid" :data-testid="'session-detail-undirected-item-' + item.uuid">
                    <ion-thumbnail slot="start">
                      <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-undirected-item-img"/>
                    </ion-thumbnail>
                    <ion-label data-testid="session-detail-undirected-item-label">
                      <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                      <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                      <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                    </ion-label>
                    <ion-note slot="end" data-testid="session-detail-undirected-item-qty">{{ item.quantity }} {{ translate('Units') }}</ion-note>
                  </ion-item>
                </template>
              </template>
            </ion-segment-content>

            <!-- Unmatched -->
            <ion-segment-content v-if="selectedSegment === 'unmatched'" class="cards" data-testid="session-detail-unmatched-content">
              <div class="search">
                <ion-searchbar v-model="searchKeyword" placeholder="Search product..." @ionInput="handleIndexedDBSearch" data-testid="session-detail-unmatched-search-input"/>
                <ion-item lines="none" data-testid="session-detail-unmatched-sort-item">
                  <ion-icon slot="start" :icon="swapVerticalOutline" />
                  <ion-select :label="translate('Sort by')" label-placement="start" :value="sessionSort" interface="popover" @ionChange="updateSessionSort($event.detail.value)">
                    <ion-select-option value="assigned">{{ translate('Assigned order') }}</ion-select-option>
                    <ion-select-option value="alphabetic">{{ translate('Alphabetical') }}</ion-select-option>
                    <ion-select-option value="lastUpdated">{{ translate('Last updated') }}</ion-select-option>
                  </ion-select>
                </ion-item>
              </div>
               <template v-if="unmatchedItems.length === 0">
                <div class="empty-state ion-padding ion-text-center" data-testid="session-detail-unmatched-empty">
                  <ion-label>
                    <h2 class="ion-margin-bottom">{{ translate("No unmatched items") }}</h2>
                    <p>{{ translate("Unmatched items are products you counted but were not found in your product catalog. Please match them before submitting for review and completing this count.") }}</p>
                  </ion-label>
                </div>
              </template>
              <template v-if="filteredItems.length">
                <ion-item-group class="unmatched-group" v-for="item in filteredItems" :key="item.uuid" :data-testid="'session-detail-unmatched-filtered-group-' + item.uuid">
                  <ion-item>
                    <ion-label data-testid="session-detail-unmatched-filtered-item-label">
                      <h2>{{ item.productIdentifier }}</h2>
                      <p>{{ getScanContext(item).scansAgo }} {{ translate("scans ago") }}</p>
                      <p>{{ timeAgo(item.createdAt) }}</p>
                    </ion-label>
                    <ion-button v-if="isSessionMutable" slot="end" fill="outline" @click="openMatchModal(item)" data-testid="session-detail-unmatched-filtered-match-btn">
                      <ion-icon :icon="searchOutline" slot="start"></ion-icon>
                      {{ translate("Match") }}
                    </ion-button>
                  </ion-item>
                  <!-- Previous good scan -->
                  <ion-item v-if="getScanContext(item).previousGood" data-testid="session-detail-unmatched-filtered-prev-good">
                    <ion-thumbnail slot="start">
                      <Image :src="getScanContext(item).previousGood.product?.mainImageUrl" :key="getScanContext(item).previousGood.product?.mainImageUrl" data-testid="session-detail-unmatched-filtered-prev-img"/>
                    </ion-thumbnail>
                    <ion-label data-testid="session-detail-unmatched-filtered-prev-label">
                      <p class="overline">{{ getScanContext(item).previousDistance }} {{ translate("scans later") }}</p>
                      <p>{{ useProductMaster().primaryId(getScanContext(item).previousGood.product) }}</p>
                      <p>{{ useProductMaster().secondaryId(getScanContext(item).previousGood.product) }}</p>
                      <p>{{ getScanContext(item).previousGood.scannedValue }}</p>
                    </ion-label>
                    <ion-icon :icon="chevronUpCircleOutline"></ion-icon>
                  </ion-item>
                  <!-- Next good scan -->
                  <ion-item lines="none" v-if="getScanContext(item).nextGood" data-testid="session-detail-unmatched-filtered-next-good">
                    <ion-thumbnail slot="start">
                      <Image :src="getScanContext(item).nextGood.product?.mainImageUrl" :key="getScanContext(item).nextGood.product?.mainImageUrl" data-testid="session-detail-unmatched-filtered-next-img"/>
                    </ion-thumbnail>
                    <ion-label data-testid="session-detail-unmatched-filtered-next-label">
                      <p class="overline">{{ getScanContext(item).nextDistance }} {{ translate("scans ago") }}</p>
                      <p>{{ useProductMaster().primaryId(getScanContext(item).nextGood.product) }}</p>
                      <p>{{ useProductMaster().secondaryId(getScanContext(item).nextGood.product) }}</p>
                      <p>{{ getScanContext(item).nextGood.scannedValue }}</p>
                    </ion-label>
                    <ion-icon :icon="chevronDownCircleOutline"></ion-icon>
                  </ion-item>
                </ion-item-group>
              </template>

              <template v-else-if="searchKeyword && !filteredItems.length">
                <div class="empty-state ion-padding ion-text-center">
                  <ion-label>{{ translate("No products found for") }} {{ searchKeyword }}</ion-label>
                </div>
              </template>

              <template v-else>
                <ion-item-group class="unmatched-group" v-for="item in unmatchedItems" :key="item.uuid" :data-testid="'session-detail-unmatched-group-' + item.uuid">
                  <ion-item>
                    <ion-label data-testid="session-detail-unmatched-item-label">
                      <h2>{{ item.productIdentifier }}</h2>
                      <p>{{ getScanContext(item).scansAgo }} {{ translate("scans ago") }}</p>
                      <p>{{ timeAgo(item.createdAt) }}</p>
                    </ion-label>
                    <ion-button v-if="isSessionMutable" slot="end" fill="outline" @click="openMatchModal(item)" data-testid="session-detail-unmatched-match-btn">
                      <ion-icon :icon="searchOutline" slot="start"></ion-icon>
                      {{ translate("Match") }}
                    </ion-button>
                  </ion-item>
                  <!-- Previous good scan -->
                  <ion-item v-if="getScanContext(item).previousGood">
                    <ion-thumbnail slot="start">
                      <Image :src="getScanContext(item).previousGood.product?.mainImageUrl" :key="getScanContext(item).previousGood.product?.mainImageUrl"/>
                    </ion-thumbnail>
                    <ion-label>
                      <p class="overline">{{ getScanContext(item).previousDistance }} {{ translate("scans later") }}</p>
                      <p>{{ useProductMaster().primaryId(getScanContext(item).previousGood.product) }}</p>
                      <p>{{ useProductMaster().secondaryId(getScanContext(item).previousGood.product) }}</p>
                      <p>{{ getScanContext(item).previousGood.scannedValue }}</p>
                    </ion-label>
                    <ion-icon :icon="chevronUpCircleOutline"></ion-icon>
                  </ion-item>
                  <!-- Next good scan -->
                  <ion-item lines="none" v-if="getScanContext(item).nextGood">
                    <ion-thumbnail slot="start">
                      <Image :src="getScanContext(item).nextGood.product?.mainImageUrl" :key="getScanContext(item).nextGood.product?.mainImageUrl"/>
                    </ion-thumbnail>
                    <ion-label>
                      <p class="overline">{{ getScanContext(item).nextDistance }} {{ translate("scans ago") }}</p>
                      <p>{{ useProductMaster().primaryId(getScanContext(item).nextGood.product) }}</p>
                      <p>{{ useProductMaster().secondaryId(getScanContext(item).nextGood.product) }}</p>
                      <p>{{ getScanContext(item).nextGood.scannedValue }}</p>
                    </ion-label>
                    <ion-icon :icon="chevronDownCircleOutline"></ion-icon>
                  </ion-item>
                </ion-item-group>
              </template>
            </ion-segment-content>

            <!-- Counted -->
            <ion-segment-content v-if="selectedSegment === 'counted'" class="cards" data-testid="session-detail-counted-content">
              <div class="search">
                <ion-searchbar v-model="searchKeyword" placeholder="Search product..." @ionInput="handleIndexedDBSearch" data-testid="session-detail-counted-search-input"/>
                <ion-item lines="none" data-testid="session-detail-counted-sort-item">
                  <ion-icon slot="start" :icon="swapVerticalOutline" />
                  <ion-select :label="translate('Sort by')" label-placement="start" :value="sessionSort" interface="popover" @ionChange="updateSessionSort($event.detail.value)">
                    <ion-select-option value="assigned">{{ translate('Assigned order') }}</ion-select-option>
                    <ion-select-option value="alphabetic">{{ translate('Alphabetical') }}</ion-select-option>
                    <ion-select-option value="lastUpdated">{{ translate('Last updated') }}</ion-select-option>
                  </ion-select>
                </ion-item>
              </div>
              <template v-if="filteredItems.length">
                <DynamicScroller :items="filteredItems" key-field="uuid" :buffer="60" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-counted-filtered-scroller">
                  <template v-slot="{ item, index, active }">
                    <DynamicScrollerItem :item="item" :index="index" :active="active">
                      <ion-item button :disabled="!isSessionMutable" :data-testid="'session-detail-counted-filtered-item-' + item.uuid" @click="openCountedItemEditor(item)">
                        <ion-thumbnail slot="start">
                          <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-counted-filtered-item-img"/>
                        </ion-thumbnail>
                        <ion-label data-testid="session-detail-counted-filtered-item-label">
                          <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                          <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                          <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                          <p v-if="item.wasUnmatched" data-testid="session-detail-counted-filtered-item-original-scan">{{ item.scannedValue }}</p>
                        </ion-label>
                        <ion-note slot="end" data-testid="session-detail-counted-filtered-item-qty">
                          {{ item.quantity }} {{ translate('Units') }}
                        </ion-note>
                      </ion-item>
                    </DynamicScrollerItem>
                  </template>
                </DynamicScroller>
              </template>

              <template v-else-if="searchKeyword && !filteredItems.length">
                <div class="empty-state ion-padding">
                  <ion-label>{{ translate("No products found") }}</ion-label>
                </div>
              </template>
              
              <template v-else>
                <DynamicScroller :items="countedItems" key-field="uuid" :buffer="60" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-counted-scroller">
                <template v-slot="{ item, index, active }">
                  <DynamicScrollerItem :item="item" :index="index" :active="active">
                    <ion-item button :disabled="!isSessionMutable" :data-testid="'session-detail-counted-item-' + item.uuid" @click="openCountedItemEditor(item)">
                      <ion-thumbnail slot="start">
                        <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" data-testid="session-detail-counted-item-img"/>
                      </ion-thumbnail>
                      <ion-label data-testid="session-detail-counted-item-label">
                        <h2>{{ getSessionItemPrimaryLabel(item) }}</h2>
                        <p v-if="getSessionItemFallbackMessage(item)">{{ getSessionItemFallbackMessage(item) }}</p>
                        <p>{{ getSessionItemSecondaryLabel(item) }}</p>
                      </ion-label>
                      <ion-note slot="end" data-testid="session-detail-counted-item-qty">{{ item.quantity }} {{ translate('Units') }}</ion-note>
                    </ion-item>
                  </DynamicScrollerItem>
                </template>
              </DynamicScroller>
            </template>
            </ion-segment-content>
          </ion-segment-view>
        </div>
      </main>
      <ion-modal :is-open="isMatchModalOpen" @didDismiss="closeMatchModal" @didPresent="focusMatchSearch" data-testid="session-detail-match-modal">
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button @click="closeMatchModal" data-testid="session-detail-match-modal-close-btn">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
            <ion-title data-testid="session-detail-match-modal-title">{{ translate("Match Product") }}</ion-title>
          </ion-toolbar>
        </ion-header>
        <ion-content data-testid="session-detail-match-modal-content">
          <ion-searchbar ref="matchSearchbar" v-model="queryString" placeholder="Search product" @ion-input="handleLiveSearch" data-testid="session-detail-match-modal-search-input" />
          <div v-if="isLoading" class="empty-state ion-padding" data-testid="session-detail-match-modal-loading">
            <ion-spinner name="crescent" />
            <ion-label>{{ translate("Searching for") }} "{{ queryString }}"</ion-label>
          </div>
          <div v-else-if="queryString && queryString.trim().length < 4" class="empty-state ion-padding" data-testid="session-detail-match-modal-min-chars-msg">
            <p>{{ translate("Type at least 4 characters to search") }}</p>
          </div>
          <template v-else-if="isSearching && products.length">
            <ion-radio-group v-model="selectedProductId" data-testid="session-detail-match-modal-radio-group">
              <ion-item v-for="product in products" :key="product.productId" :data-testid="'session-detail-match-modal-item-' + product.productId">
                <ion-thumbnail slot="start">
                  <Image :src="product?.mainImageUrl" :key="product?.mainImageUrl" data-testid="session-detail-match-modal-item-img"/>
                </ion-thumbnail>
                <ion-radio :value="product.productId" :data-testid="'session-detail-match-modal-radio-' + product.productId">
                  <ion-label data-testid="session-detail-match-modal-item-label">
                    {{ useProductMaster().primaryId(product) || product.productName }}
                    <p>{{ useProductMaster().secondaryId(product) }}</p>
                  </ion-label>
                </ion-radio>
              </ion-item>
            </ion-radio-group>
          </template>
          <div v-else-if="queryString.trim() && isSearching && !products.length" class="empty-state ion-padding">
            <p>{{ translate("No results found") }}</p>
          </div>
          <div v-else class="empty-state ion-padding">
            <img src="../assets/images/empty-state-add-product-modal.png" alt="empty-state" />
            <p>{{ translate("Enter a SKU or product name to search a product") }}</p>
          </div>
          <ion-fab vertical="bottom" horizontal="end" slot="fixed" data-testid="session-detail-match-modal-fab">
            <ion-fab-button :disabled="!selectedProductId" @click="saveMatchProduct" data-testid="session-detail-match-modal-save-btn">
              <ion-icon :icon="saveOutline" />
            </ion-fab-button>
          </ion-fab>
        </ion-content>
      </ion-modal>
      <!-- Edit Session Modal -->
      <ion-modal :is-open="isEditNewSessionModalOpen" @did-dismiss="isEditNewSessionModalOpen = false"
        :presenting-element="(pageRef as any)?.$el" :keep-contents-mounted="true" data-testid="session-detail-edit-modal">
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button @click="isEditNewSessionModalOpen = false" fill="clear" aria-label="Close" data-testid="session-detail-edit-modal-close-btn">
                <ion-icon :icon="closeOutline" slot="icon-only" />
              </ion-button>
            </ion-buttons>
            <ion-title data-testid="session-detail-edit-modal-title">{{ translate("Edit session") }}</ion-title>
          </ion-toolbar>
        </ion-header>
        <ion-content data-testid="session-detail-edit-modal-content">
          <ion-item data-testid="session-detail-edit-modal-name-item">
            <ion-label position="stacked">{{ translate("Name") }}</ion-label>
            <ion-input v-model="newCountName" placeholder="category, section, or person" data-testid="session-detail-edit-modal-name-input"></ion-input>
            <ion-note slot="helper">{{ translate("Add a name to help identify what inventory is counted in this session")}}</ion-note>
          </ion-item>

          <ion-list data-testid="session-detail-edit-modal-area-list">
            <ion-list-header>{{ translate("Area")}}</ion-list-header>

            <ion-radio-group v-model="selectedArea" data-testid="session-detail-edit-modal-area-radio-group">
              <ion-item v-for="area in areas" :key="area.value" :data-testid="'session-detail-edit-modal-area-item-' + area.value">
                <ion-radio label-placement="start" :value="area.label" :data-testid="'session-detail-edit-modal-area-radio-' + area.value">{{ area.label }}</ion-radio>
              </ion-item>
            </ion-radio-group>
          </ion-list>

          <ion-fab vertical="bottom" horizontal="end" slot="fixed" data-testid="session-detail-edit-modal-fab">
            <ion-fab-button @click="updateSessionOnServer" data-testid="session-detail-edit-modal-save-btn">
              <ion-icon :icon="checkmarkDoneOutline" />
            </ion-fab-button>
          </ion-fab>
        </ion-content>
      </ion-modal>
      <ion-modal :is-open="isImageModalOpen" @didDismiss="closeImagePreview">
        <ion-content class="ion-padding image-preview-modal">
          <ion-img :src="largeImage" />
        </ion-content>
      </ion-modal>

      <!-- Recent scans (mobile bottom sheet) -->
      <ion-modal :is-open="isRecentScansOpen" :breakpoints="[0, 0.5, 0.9]" :initial-breakpoint="0.9" @didDismiss="isRecentScansOpen = false" data-testid="session-detail-recent-scans-modal">
        <ion-header>
          <ion-toolbar>
            <ion-title data-testid="session-detail-recent-scans-title">{{ translate("Recent scans") }}</ion-title>
            <ion-note slot="end">{{ events.length }} {{ translate("scans") }}</ion-note>
            <ion-buttons slot="end">
              <ion-button @click="isRecentScansOpen = false" :aria-label="translate('Close')" data-testid="session-detail-recent-scans-close-btn">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>
        <ion-content data-testid="session-detail-recent-scans-content">
          <ion-button expand="block" fill="outline" class="ion-margin-horizontal ion-margin-top" :disabled="!isSessionMutable" @click="goHandCountedFromSheet" data-testid="session-detail-recent-add-hand-counted">
            {{ translate("Add hand-counted items") }}
            <ion-icon slot="end" :icon="addOutline" />
          </ion-button>
          <div v-if="!events.length" class="empty-state ion-padding">
            <ion-label>{{ translate("Items you scan or count will show on this list. Focus your scanner on the input field to begin.") }}</ion-label>
          </div>
          <DynamicScroller v-else :items="events" key-field="id" :buffer="60" class="virtual-list" :min-item-size="64" :emit-update="true" data-testid="session-detail-recent-scans-scroller">
            <template v-slot="{ item, index, active }">
              <DynamicScrollerItem :item="item" :index="index" :active="active">
                <ion-item :data-testid="'session-detail-recent-event-' + item.id">
                  <div slot="start" class="img-preview">
                    <ion-thumbnail>
                      <Image :src="item.product?.mainImageUrl || defaultImage" :key="item.product?.mainImageUrl" />
                    </ion-thumbnail>
                    <ion-badge class="qty-badge" color="medium">{{ item.quantity }}</ion-badge>
                  </div>
                  <ion-label>
                    {{ item.scannedValue }}
                    <p>{{ timeAgo(item.createdAt) }}</p>
                  </ion-label>
                  <ion-button v-if="isSessionMutable && item.aggApplied === 1 && !negatedScanEventIds.has(item.id) && item.quantity > 0" fill="clear" color="medium" slot="end" @click="confirmRemoveScan(item)" :aria-label="translate('Remove scan')" data-testid="session-detail-recent-event-remove-btn">
                    <ion-icon slot="icon-only" :icon="trashOutline" />
                  </ion-button>
                </ion-item>
              </DynamicScrollerItem>
            </template>
          </DynamicScroller>
        </ion-content>
      </ion-modal>
      <PendingItemCountSheet
        :is-open="isPendingItemCountSheetOpen"
        :item="pendingItemForCount"
        :can-view-quantity-on-hand="showQoh"
        :save-count="savePendingItemCount"
        @close="isPendingItemCountSheetOpen = false"
      />
      <ion-alert :is-open="showSubmitAlert" :header="translate('Complete session')" :message="translate('You’re about to complete this session in the cycle count and won’t be able to edit it again. After all sessions are completed, submit the cycle count for approval from the review cycle count page.')"
        :buttons="[
          { text: 'Cancel', role: 'cancel', handler: () => showSubmitAlert = false },
          { text: 'Submit', role: 'confirm', handler: confirmSubmit }
        ]"
        @didDismiss="showSubmitAlert = false"
        data-testid="session-detail-submit-alert"/>

      <ion-alert :is-open="showDiscardAlert" :header="translate('Discard session')" :message="translate('This session will be discarded and it won\'t be included for review when analyzing variances.')"
        :buttons="[
          { text: translate('Cancel'), role: 'cancel', handler: () => showDiscardAlert = false },
          { text: translate('Discard'), role: 'confirm', handler: confirmDiscard }
        ]"
        @didDismiss="showDiscardAlert = false"
        data-testid="session-detail-discard-alert"/>
    </ion-content>
    <ion-alert :is-open="showRemoveConfirmAlert" :header="translate('Remove scan')" :message="removeConfirmMessage" :buttons="removeConfirmButtons" @didDismiss="resetRemoveConfirm" data-testid="session-detail-remove-confirm-alert"/>

    <!-- Mobile action bar -->
    <ion-footer class="mobile-action-bar" data-testid="session-detail-mobile-action-bar">
      <ion-toolbar>
        <ion-item v-if="isKeyboardEntryOpen && canCountOnMobile" lines="none" data-testid="session-detail-mobile-scan-item">
          <ion-label position="stacked">{{ barcodeIdentifierDescription }}</ion-label>
          <ion-input ref="mobileScanInput" v-model="scannedValue" placeholder="Scan or type a barcode" @keyup.enter="handleScan" data-testid="session-detail-mobile-scan-input"></ion-input>
        </ion-item>
        <div class="mobile-actions">
          <ion-button fill="outline" class="icon-action" @click="openRecentScans" :aria-label="translate('Recent scans')" data-testid="session-detail-recent-scans-btn">
            <ion-icon slot="icon-only" :icon="listOutline" />
            <ion-badge v-if="events.length" color="primary" class="action-badge">{{ events.length }}</ion-badge>
          </ion-button>
          <ion-button class="scan-action" :disabled="!canCountOnMobile" @click="openCamera" data-testid="session-detail-scan-barcode-btn">
            <ion-icon slot="start" :icon="scanOutline" />
            {{ translate("Scan barcode") }}
          </ion-button>
          <ion-button fill="outline" class="icon-action" :color="isKeyboardEntryOpen ? 'primary' : undefined" :disabled="!canCountOnMobile" @click="toggleKeyboardEntry" :aria-label="translate('Keyboard entry')" data-testid="session-detail-keyboard-toggle-btn">
            <ion-icon slot="icon-only" :icon="keypadOutline" />
          </ion-button>
        </div>
      </ion-toolbar>
    </ion-footer>

    <CameraScanner :is-open="isCameraOpen" :pending-items="cameraPendingItems" :resolve-product="resolveProductForConfirm" :record-scan="onCameraScan" @close="isCameraOpen = false" />
  </ion-page>
</template>


<script setup lang="ts">
import { IonPopover, IonAlert, IonBackButton, IonButtons, IonBadge, IonButton, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle, IonContent, IonFooter, IonHeader, IonIcon, IonInput, IonImg, IonItem, IonLabel, IonList, IonListHeader, IonNote, IonPage, IonSearchbar, IonSelect, IonSelectOption, IonSpinner, IonSegment, IonSegmentButton, IonSegmentContent, IonSegmentView, IonThumbnail, IonTitle, IonToolbar, IonFab, IonFabButton, IonModal, IonRadio, IonRadioGroup, onIonViewDidEnter, onIonViewDidLeave } from '@ionic/vue';
import { addOutline, chevronUpCircleOutline, chevronDownCircleOutline, searchOutline, barcodeOutline, checkmarkCircleOutline, checkmarkDoneOutline, exitOutline, pencilOutline, saveOutline, closeOutline, ellipsisVerticalOutline, gitBranchOutline, helpCircleOutline, hourglassOutline, swapVerticalOutline, statsChartOutline, listOutline, scanOutline, keypadOutline, trashOutline } from 'ionicons/icons';
import { ref, computed, defineProps, nextTick, watch, watchEffect, toRaw } from 'vue';
import { useSessionItemDisplay } from "@/composables/useSessionItemDisplay";
import { useProductMaster } from '@/composables/useProductMaster';
import { useInventoryCountImport } from '@/composables/useInventoryCountImport';
import { commonUtil, translate, logger } from '@common';
import { WorkerFactory } from '@common/core/workerFactory';
import { loader } from '@/services/uiUtils';
import { finishSessionTeardown, waitForSessionTeardown, trackSessionStatusChange, waitForSessionStatusChanges } from '@/services/sessionSyncLifecycle';
import { describeWorkerError, isWorkerLoadFailure, withTimeout, WORKER_RESTART_ATTEMPTS, WORKER_RESTART_DELAY_MS } from '@/services/workerStartup';
import Image from "@/components/Image.vue";
import router from '@/router';
import type { Remote } from 'comlink'
import type { LockHeartbeatWorker } from '@/workers/lockHeartbeatWorker';
import LockHeartbeatWorkerUrl from '@/workers/lockHeartbeatWorker?worker&url';
import { useUserProfile } from '@/stores/userProfileStore';
import { playScanSuccessFeedback, prepareScanSuccessFeedback } from '@/services/scanFeedback';
import { createCameraScanProductLookupContext } from '@/services/cameraScanProduct';
import { DynamicScroller, DynamicScrollerItem } from 'vue-virtual-scroller'
import ProgressBar from '@/components/ProgressBar.vue';
import CameraScanner from '@/components/CameraScanner.vue';
import PendingItemCountSheet, { type PendingItemCountSheetItem } from '@/components/PendingItemCountSheet.vue';
import { useInventoryCountRun } from '@/composables/useInventoryCountRun';
import { useProductStore } from '@/stores/productStore';
import { debounce } from "lodash-es";
import defaultImage from "@/assets/images/defaultImage.png";
import { DateTime } from 'luxon';
import { from, Subscription } from 'rxjs';
import { InventorySyncWorker } from '@/workers/backgroundAggregation';
import Actions from "@/authorization/actions";
import InventorySyncWorkerUrl from '@/workers/backgroundAggregation?worker&url';
import { db } from '@/services/appInitializer';

const props = defineProps<{
  workEffortId: string;
  inventoryCountImportId: string;
  inventoryCountTypeId: string;
}>();

const scannedValue = ref('');
const events = ref<any[]>([]);
const selectedSegment = ref('counted');
const countDashboard = ref<HTMLElement | null>(null);
const stats = ref({ productsCounted: 0, totalUnits: 0, unmatched: 0 });
const totalUnitsCount = ref(0);
const subscriptions: Subscription[] = [];
const listSubscriptions: Subscription[] = [];
const barcodeInput = ref();
const isScannerFocused = ref(false);
const sessionLocked = ref(false);
const unmatchedItems = ref<any[]>([]);
const countedItems = ref<any[]>([]);
const uncountedItems = ref<any[]>([]);
const undirectedItems = ref<any[]>([]);
const isMatchModalOpen = ref(false);
const isLoading = ref(false);
const isSearching = ref(false);
const queryString = ref('');
const matchSearchbar = ref();
const selectedProductId = ref('');
const matchedItem = ref<any>(null);
const products = ref<any[]>([]);
const inventoryCountImport = ref();
const newCountName = ref();
const searchKeyword = ref('')
const filteredItems = ref<any[]>([])
const currentLock = ref<any>(null);
const isNewLockAcquired = ref(false);
const showSubmitAlert = ref(false)
const showDiscardAlert = ref(false)
const workEffort = ref<any>(null);
const timeLeft = ref('');
const timerColor = ref('medium');
let timerInterval: any = null;

//Progress bar
const totalItems = ref(0)
const loadedItems = ref(0)
const isLoadingItems = ref(true)

// Remove ScanEvent Record
const showScanAction = ref(false)
const selectedScan = ref<any>(null)
const popoverTrigger = ref('')

let lockWorker: Remote<LockHeartbeatWorker> | null = null
let lockLeaseSeconds = 300
let lockGracePeriod = 300
const showQoh = computed(() => useUserProfile().hasPermission(Actions.APP_INV_CNT_VIEW_QOH));
const getGoodIdentificationOptions = computed(() => useProductStore().getGoodIdentificationOptions);
const barcodeIdentifierPref = computed(() => useProductStore().getBarcodeIdentificationPref);
const barcodeIdentifierDescription = computed(() => getGoodIdentificationOptions.value?.find((opt: any) => opt.goodIdentificationTypeId === barcodeIdentifierPref.value)?.description);
const negatedScanEventIds = computed(() => {
  return new Set(
    events.value
      .map((event: any) => event.negatedScanEventId)
      .filter(id => id != null && id != '')
  )
})

const pageRef = ref(null);

const isEditNewSessionModalOpen = ref(false);

// Mobile scan surfaces
const isCameraOpen = ref(false);
const isRecentScansOpen = ref(false);
const isKeyboardEntryOpen = ref(false);
const mobileScanInput = ref();
const isPendingItemCountSheetOpen = ref(false);
const pendingItemForCount = ref<PendingItemCountSheetItem | null>(null);

const areas = [
  { value: 'back_stock', label: 'Back stock' },
  { value: 'display', label: 'Display' },
  { value: 'floor_wall', label: 'Floor - wall' },
  { value: 'floor_shelf', label: 'Floor - shelf' },
  { value: 'overflow', label: 'Overflow' },
  { value: 'register', label: 'Register' },
];
const selectedArea = ref(areas[0].value);

let aggregationWorker: Worker | null = null
let aggregationWorkerApi: Remote<InventorySyncWorker> | null = null
// The user, facility and token this visit's worker runs with; leaving flushes with the same values.
let sessionContext: ReturnType<typeof getAggregationContext> | null = null

const countTypeLabel = computed(() =>
  props.inventoryCountTypeId === 'HARD_COUNT' ? 'Hard Count' : 'Directed Count'
);
const isDirected = computed(() => props.inventoryCountTypeId === 'DIRECTED_COUNT');
const isSessionInProgress = computed(() => inventoryCountImport.value?.statusId === 'SESSION_ASSIGNED');
const isSubmitting = ref(false);
const isSessionReady = ref(false);
// Set when the latest entry failed to load, so the page can offer a retry.
const sessionLoadFailed = ref(false);
// Each visit gets a new id. Async work started by a visit stops once the id
// changes, so a late response cannot start workers, change the page or navigate.
let viewId = 0;
const isCurrentView = (id: number) => id === viewId;
const isSessionMutable = computed(() => isSessionReady.value && isSessionInProgress.value && !sessionLocked.value && !isSubmitting.value);
// Mobile action bar shows for a not-yet-started (SESSION_CREATED) session too, so the user can start counting.
const canCountOnMobile = computed(() =>
  isSessionReady.value && ['SESSION_CREATED', 'SESSION_ASSIGNED'].includes(inventoryCountImport.value?.statusId) && !sessionLocked.value && !isSubmitting.value
);

const cameraPendingItems = computed(() => {
  if (!isDirected.value) return [];
  return uncountedItems.value.map((item: any) => ({
    primary: getSessionItemPrimaryLabel(item),
    secondary: getSessionItemSecondaryLabel(item),
    imageUrl: item.product?.mainImageUrl,
  }));
});

const lastScannedEvent = computed(() => events.value[0]);

const lastScannedProductTotal = computed(() => {
  if (!lastScannedEvent.value) return 0;

  // If the last scanned event has an associated product, calculate the total aggregated quantity.
  if (lastScannedEvent.value.productId) {
    const productId = lastScannedEvent.value.productId;

    const total = [...countedItems.value, ...undirectedItems.value]
      .filter(item => item.productId === productId)
      .reduce((sum, item) => sum + (Number(item.quantity) || 0), 0);

    return total;
  }

  // If the event is not yet aggregated, fall back to showing the quantity of the single scan event.
  return lastScannedEvent.value.quantity;
});

const hasSessionStarted = computed(() =>
  inventoryCountImport.value?.statusId && inventoryCountImport.value.statusId !== 'SESSION_CREATED'
);

const scannerButtonColor = computed(() => {
  if (inventoryCountImport.value?.statusId === 'SESSION_CREATED') return 'success';
  if (hasSessionStarted.value && !isScannerFocused.value) return 'danger';
  return 'success';
});

const scannerButtonLabel = computed(() => {
  if (inventoryCountImport.value?.statusId === 'SESSION_CREATED') return translate('Start counting');
  if (isScannerFocused.value) return translate('Scanner ready');
  return translate('Resume counting');
});

const scannerButtonDisabled = computed(() =>
  !isSessionReady.value
  || sessionLocked.value
  || isSubmitting.value
  || !['SESSION_CREATED', 'SESSION_ASSIGNED'].includes(inventoryCountImport.value?.statusId)
  || (isSessionInProgress.value && isScannerFocused.value)
);

const userProfile = useUserProfile()
const sessionSort = computed({
  get: () => userProfile.getSessionDetailFilters?.sort || 'assigned',
  set: (value: string) => userProfile.updateUiFilter('sessionDetail', 'sort', value)
})

function updateSessionSort(value: string) {
  sessionSort.value = value
}

async function scrollToSegmentContent(event: MouseEvent) {
  const dashboard = countDashboard.value
  const segment = event.currentTarget as HTMLElement | null
  if (!dashboard || !segment) return

  await nextTick()

  const dashboardBounds = dashboard.getBoundingClientRect()
  const segmentBounds = segment.getBoundingClientRect()
  const top = dashboard.scrollTop + segmentBounds.top - dashboardBounds.top - dashboard.clientTop
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches

  dashboard.scrollTo({
    top: Math.max(0, top),
    behavior: reducedMotion ? 'auto' : 'smooth'
  })
}

const { getSessionItemPrimaryLabel, getSessionItemSecondaryLabel, getSessionItemFallbackMessage, getResolvedProductIdentifierValue } = useSessionItemDisplay();

watchEffect(() => {
  const distinctProducts = new Set(countedItems.value.map(item => item.productId)).size
  stats.value = {
    productsCounted: distinctProducts,
    totalUnits: totalUnitsCount.value,
    unmatched: unmatchedItems.value.length
  }
})

const debouncedMatchSearch = debounce(async () => {
  if (queryString.value.trim().length < 4) {
    products.value = []
    isSearching.value = false
    return
  }

  isSearching.value = true
  await getProducts()
}, 1000)

function clearListSubscriptions() {
  listSubscriptions.forEach(subscription => subscription.unsubscribe())
  listSubscriptions.length = 0
}

function initializeListSubscriptions() {
  clearListSubscriptions()

  listSubscriptions.push(
    from(useInventoryCountImport().getUnmatchedItems(props.inventoryCountImportId, sessionSort.value)).subscribe((items: any) => (unmatchedItems.value = items))
  )
  listSubscriptions.push(
    from(useInventoryCountImport().getCountedItems(props.inventoryCountImportId, sessionSort.value)).subscribe((items: any) => (countedItems.value = items))
  )
  listSubscriptions.push(
    from(useInventoryCountImport().getUncountedItems(props.inventoryCountImportId, sessionSort.value)).subscribe((items: any) => (uncountedItems.value = items))
  )
  listSubscriptions.push(
    from(useInventoryCountImport().getUndirectedItems(props.inventoryCountImportId, sessionSort.value)).subscribe((items: any) => (undirectedItems.value = items))
  )
}

watch(sessionSort, () => {
  if (!subscriptions.length) return
  initializeListSubscriptions()
})

watch(selectedSegment, () => {
  searchKeyword.value = ""
  filteredItems.value = []
})

onIonViewDidEnter(enterSession);
onIonViewDidLeave(leaveSession);

async function enterSession() {
  const id = ++viewId;
  isSessionReady.value = false;
  sessionLoadFailed.value = false;
  try {
    // A previous visit's worker may still be flushing; two workers must not
    // aggregate the same scans.
    await waitForSessionTeardown();
    if (!isCurrentView(id)) return;
    await waitForSessionStatusChanges(props.inventoryCountImportId);
    if (!isCurrentView(id)) return;
    await startSession(id);
    if (!isCurrentView(id)) return;
    await fetchWorkEffort(id);
    if (!isCurrentView(id)) return;
    if (!['SESSION_SUBMITTED', 'SESSION_VOIDED'].includes(inventoryCountImport.value?.statusId)) {
      await handleSessionLock(id);
      // Leaving during the lock request must not start the sync worker below.
      if (!isCurrentView(id)) return;
    }

    if (props.inventoryCountTypeId === 'DIRECTED_COUNT') selectedSegment.value = 'uncounted';
    
    initializeListSubscriptions()
    subscriptions.push(
      from(useInventoryCountImport().getScanEvents(props.inventoryCountImportId)).subscribe((scans: any) => { events.value = scans; })
    );
    subscriptions.push(
      from(useInventoryCountImport().getTotalCountedUnits(props.inventoryCountImportId)).subscribe((total: any) => {
        totalUnitsCount.value = total;
      })
    );

    // Start the background aggregation worker and schedule periodic aggregation
    sessionContext = getAggregationContext()
    startAggregationWorker(id, 0)
    if (isCurrentView(id)) {
      isSessionReady.value = true;
      focusScanner();
    }
  } catch (error) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error("Failed to load session details", error);
    if(isCurrentView(id)) {
      // A failure before items load would otherwise leave the progress overlay up.
      isLoadingItems.value = false;
      sessionLoadFailed.value = true;
      commonUtil.showToast(`${translate("Failed to load session details")}. ${serverError}`);
    }
  }
}

function startAggregationWorker(id: number, attempt: number) {
  const bgWorker = WorkerFactory.createWorker<InventorySyncWorker>(new URL(InventorySyncWorkerUrl, import.meta.url))
  const worker = bgWorker.worker
  aggregationWorker = worker
  aggregationWorkerApi = bgWorker.api
  worker.onmessage = (event) => {
    const { type, count } = event.data
    if (type === 'log') {
      logger[event.data.level === 'warn' ? 'warn' : 'info'](event.data.message)
    } else if (type === 'aggregationComplete') {
      console.info(`Aggregated ${count} products from scans`)
    }
  }
  worker.onerror = (event) => {
    if (!isWorkerLoadFailure(event)) {
      logger.error(`Count sync worker error sessionId=${props.inventoryCountImportId} error=${describeWorkerError(event)}`);
      return;
    }
    // The script did not download (the connection dropped). Scans stay on the device; start the worker again.
    logger.warn(`Count sync worker did not load sessionId=${props.inventoryCountImportId} attempt=${attempt + 1}`);
    if (!isCurrentView(id) || aggregationWorker !== worker || attempt >= WORKER_RESTART_ATTEMPTS) return;
    worker.terminate();
    setTimeout(() => {
      if (isCurrentView(id) && aggregationWorker === worker) startAggregationWorker(id, attempt + 1);
    }, WORKER_RESTART_DELAY_MS);
  };
  worker.onmessageerror = (err) => {
    logger.error('[Worker Message Error]', err);
  };
  worker.postMessage({
    type: 'schedule',
    payload: {
      workEffortId: props.workEffortId,
      inventoryCountImportId: props.inventoryCountImportId,
      intervalMs: 8000,
      context: sessionContext
    }
  })
}

// Retrying runs the same teardown and entry as leaving and coming back, so
// anything the failed attempt started is stopped before a new attempt begins.
async function retrySessionLoad() {
  leaveSession();
  await enterSession();
}

function leaveSession() {
  viewId++
  isSessionReady.value = false
  isCameraOpen.value = false
  clearListSubscriptions()
  subscriptions.forEach(subscription => subscription.unsubscribe());
  subscriptions.length = 0;
  if (timerInterval) clearInterval(timerInterval);

  // Ionic does not await leave hooks, so register the final flush synchronously;
  // the next session entry and Track progress wait for it.
  const worker = aggregationWorker
  const workerApi = aggregationWorkerApi
  const heartbeat = lockWorker
  const inventoryCountImportId = props.inventoryCountImportId
  // The context the worker was started with. After a logout the store no longer has a facility or user, and
  // reading them here threw ("Cannot read properties of null (reading 'facilityId')"), which skipped the final sync.
  const context = sessionContext || getAggregationContext()
  sessionContext = null
  aggregationWorker = null
  aggregationWorkerApi = null
  lockWorker = null

  finishSessionTeardown(async () => {
    try {
      if (workerApi) {
        await workerApi.stopScheduling()
        await workerApi.flushSession(inventoryCountImportId, context)
      }
    } catch (err) {
      console.warn('[Session] Final sync did not complete; counts remain pending on this device', err)
    } finally {
      worker?.terminate()
      if (heartbeat) await heartbeat.stopHeartbeat()
    }
  })
}

async function fetchWorkEffort(id = viewId) {
  try {
    const resp = await useInventoryCountRun().getWorkEffort({ workEffortId: props.workEffortId });
    if (resp?.status === 200 && isCurrentView(id)) {
      workEffort.value = resp.data;
      updateTimer();
      timerInterval = setInterval(updateTimer, 1000);
    }
  } catch (err) {
    logger.error('Failed to fetch work effort', err);
  }
}

function updateTimer() {
  if (!workEffort.value?.estimatedCompletionDate) return;
  
  const now = DateTime.now();
  const due = DateTime.fromMillis(workEffort.value.estimatedCompletionDate);
  const diff = due.diff(now, ['days', 'hours', 'minutes', 'seconds']);
  
  if (diff.as('milliseconds') < 0) {
    timeLeft.value = translate("Overdue") + " " + due.toRelative();
    timerColor.value = "danger";
    return;
  }

  const days = Math.floor(diff.days);
  const hours = Math.floor(diff.hours);
  const minutes = Math.floor(diff.minutes);
  const seconds = Math.floor(diff.seconds);

  if (days > 0) {
    timeLeft.value = translate("Due in") + ` ${days}d ${hours}h`;
    timerColor.value = "medium";
  } else if (hours > 0) {
    timeLeft.value = translate("Due in") + ` ${hours}h ${minutes}m ${seconds}s`;
    timerColor.value = hours < 4 ? "warning" : "medium";
  } else {
    timeLeft.value = translate("Due in") + ` ${minutes}m ${seconds}s`;
    timerColor.value = "danger";
  }
}

function openEditSessionModal() {
  isEditNewSessionModalOpen.value = true;
  newCountName.value = inventoryCountImport.value.countImportName;
}

async function updateSessionOnServer() {
  try {
    const resp = await useInventoryCountImport().updateSession({
      inventoryCountImportId: props.inventoryCountImportId,
      countImportName: newCountName.value,
      facilityAreaId: selectedArea.value,
      fromDate: currentLock.value?.fromDate
    });

    if (resp?.status === 200 && resp.data) {
      inventoryCountImport.value.countImportName = newCountName.value;
      inventoryCountImport.value.facilityAreaId = selectedArea.value
      commonUtil.showToast(translate("Session Updated Successfully"))
    } else {
      throw resp;
    }
  } catch (error) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error(error);
    commonUtil.showToast(`${translate("Failed to update session details")}. ${serverError}`);
  }
  isEditNewSessionModalOpen.value = false;
}

async function startSession(id = viewId) {
  try {
    const resp = await useInventoryCountImport().getInventoryCountImportSession({ inventoryCountImportId: props.inventoryCountImportId });
    if (!isCurrentView(id)) return;
    if (resp?.status === 200 && resp.data) {
      inventoryCountImport.value = resp.data;
    } else {
      logger.error("Session not Found");
      throw resp;
    }

    await getTotalItemCount();

    // Load InventoryCountImportItem records into IndexedDB
    const sessionItemsCount = await useInventoryCountImport().getInventoryCountImportItemsCount(props.inventoryCountImportId);

    // Also reload when the device still holds uncounted items saved as 0 by an earlier release.
    if (!sessionItemsCount || totalItems.value !== sessionItemsCount
      || await useInventoryCountImport().hasUnconfirmedZeroRecords(props.inventoryCountImportId)) {
      console.log("[Session] No local records found, fetching from backend...");
      await loadInventoryItemsWithProgress();
    } else {
      isLoadingItems.value = false
    }

    // Prefetch product details for all related productIds
    const productIds = await useInventoryCountImport().getSessionProductIds(props.inventoryCountImportId);
    if (productIds.length) {
      // fire asynchronously, don’t block UI
      useProductMaster().prefetch(productIds)
        .then(() => console.info(`Prefetch ${productIds.length} products hydrated`))
        .catch(err => console.warn('Prefetch Failed:', err))
    }    commonUtil.showToast('Session ready to start counting');
  } catch (err) {
    // The entry handler reports the failure; a second toast here would repeat it.
    throw err;
  }

}

async function loadInventoryItemsWithProgress() {
  loadedItems.value = 0
  isLoadingItems.value = true
  const pageSize = 500
  let pageIndex = 0
  let totalFetched = 0

  try {
    let hasMore = true
    while (hasMore) {
      const resp = await useInventoryCountImport().getSessionItemsByImportId({
        inventoryCountImportId: props.inventoryCountImportId,
        facilityId: useProductStore().getCurrentFacility?.facilityId,
        pageIndex,
        pageSize
      })

      if (resp?.status !== 200 || !resp.data?.length) break

      const items = resp.data
      totalFetched += items.length
      loadedItems.value = totalFetched

      // store in IndexedDB
      await useInventoryCountImport().storeInventoryCountItems(items)

      if (items.length < pageSize) {
        hasMore = false
        break
      }
      pageIndex++
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error('Error loading items with progress', err);
    commonUtil.showToast(`${translate('Failed to load session items')}. ${serverError}`);
  } finally {
    isLoadingItems.value = false
  }
}

async function focusScanner() {
  if (!isSessionMutable.value) return;

  filteredItems.value = [];
  searchKeyword.value = '';

  setTimeout(() => {
    const el = barcodeInput.value?.$el;

    if (el && typeof el.setFocus === 'function') {
      el.setFocus();
      isScannerFocused.value = true;
    } else {
      console.warn('Scanner element not ready', el);
    }
  }, 0);
}

async function recordScannedCode(code: string, quantity = 1, source?: string) {
  console.log(`[PROCESS LOG] 1. recordScannedCode called with code: ${code}, quantity: ${quantity}`);
  const value = (code || '').trim();
  if (!value || !isSessionMutable.value) return false;

  try {
    await useInventoryCountImport().recordScan({ inventoryCountImportId: props.inventoryCountImportId, productIdentifier: value, quantity, source });
    filteredItems.value = [];
    searchKeyword.value = '';
    await playScanSuccessFeedback();
    return true;
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate('Failed to record scan')}. ${serverError}`);
    return false;
  }
}

function openPendingItemCountSheet(item: any) {
  if (!isSessionMutable.value) return;

  const productIdentifier = getResolvedProductIdentifierValue(item.product, barcodeIdentifierPref.value)
    || item.productIdentifier
    || item.productId;
  if (!productIdentifier) {
    commonUtil.showToast(translate('Unable to identify this product for counting'));
    return;
  }

  pendingItemForCount.value = {
    primary: getSessionItemPrimaryLabel(item),
    secondary: getSessionItemSecondaryLabel(item),
    imageUrl: item.product?.mainImageUrl,
    productIdentifier,
    quantityOnHand: item.inventory?.quantityOnHandTotal ?? item.systemQuantityOnHand ?? null,
  };
  isPendingItemCountSheetOpen.value = true;
}

// Tapping a counted item edits its total. Scanner scans carry no product id until the worker matches them,
// so let the worker aggregate first; otherwise the sheet shows a stale total and the saved difference overcounts.
let isOpeningCountedItemEditor = false;
async function openCountedItemEditor(item: any) {
  if (!isSessionMutable.value || !item.productId || isOpeningCountedItemEditor) return;
  isOpeningCountedItemEditor = true;
  try {
    await loader.present(translate('Syncing count...'));
    await finalizeAggregationAndSync();
    const current = (await useInventoryCountImport().readAssignedHandCountItems(props.inventoryCountImportId))
      .find((record: any) => record.productId === item.productId);
    if (!current) throw new Error('Counted item unavailable');
    pendingItemForCount.value = {
      primary: getSessionItemPrimaryLabel(item),
      secondary: getSessionItemSecondaryLabel(item),
      imageUrl: item.product?.mainImageUrl,
      productIdentifier: item.productId,
      quantityOnHand: item.inventory?.quantityOnHandTotal ?? item.systemQuantityOnHand ?? null,
      productId: item.productId,
      currentQuantity: Number(current.quantity || 0),
    };
    isPendingItemCountSheetOpen.value = true;
  } catch (err) {
    console.error(err);
    commonUtil.showToast(translate('Unable to edit this count'));
  } finally {
    loader.dismiss();
    isOpeningCountedItemEditor = false;
  }
}

async function savePendingItemCount(item: PendingItemCountSheetItem, quantity: number) {
  if (item.currentQuantity === undefined || item.currentQuantity === null) return recordScannedCode(item.productIdentifier, quantity, 'count_sheet');
  // A new total is saved as the difference from the current count. An entered zero stays counted.
  // Aggregate scans made since the sheet opened, so the count check rejects the save instead of overcounting.
  try {
    await finalizeAggregationAndSync();
    await useInventoryCountImport().saveHandCountTotals(props.inventoryCountImportId,
      [{ productId: item.productId!, quantity, expectedQuantity: item.currentQuantity }], userProfile.getUserProfile?.username, 'edit_sheet');
    return true;
  } catch (err) {
    console.error(err);
    commonUtil.showToast(translate('Could not save the count. Reopen the item and try again.'));
    return false;
  }
}

async function handleScan() {
  console.log(`[PROCESS LOG] 0. handleScan triggered (Hardware/Keyboard scanner)`);
  prepareScanSuccessFeedback();
  const value = scannedValue.value.trim();
  if (!value) return;
  scannedValue.value = '';
  await recordScannedCode(value, 1);
}

// Camera scanner (web / @zxing) funnels into the same offline-first scan pipeline as the hardware scanner.
async function onCameraScan(code: string, quantity: number) {
  console.log(`[PROCESS LOG] 0. onCameraScan triggered (Camera) with code: ${code}`);

  const saved = await recordScannedCode(code, quantity);
  if (!saved) return { saved: false, savedScanCount: 0 };

  const savedScanCount = await db.scanEvents
    .where('inventoryCountImportId')
    .equals(props.inventoryCountImportId)
    .and((event: any) => event.scannedValue === code && Number(event.quantity) > 0)
    .count();

  return { saved: true, savedScanCount };
}

// Resolve a scanned barcode to product details for the camera "confirm each" sheet (best-effort, local-first).
async function resolveProductForConfirm(code: string) {
  try {
    const barcodeIdentification = useProductStore().getBarcodeIdentificationPref;
    const context = createCameraScanProductLookupContext({
      maargUrl: commonUtil.getMaargURL(),
      token: commonUtil.getToken(),
      barcodeIdentification,
    });
    const productId = await useProductMaster().findProductByIdentification(barcodeIdentification, code, context);
    if (!productId) return null;
    const { product } = await useProductMaster().getById(productId);
    if (!product) return null;
    const countedSoFar = [...countedItems.value, ...undirectedItems.value]
      .filter((item: any) => item.productId === productId)
      .reduce((sum: number, item: any) => sum + (Number(item.quantity) || 0), 0);
    return {
      primary: useProductMaster().primaryId(product) || product.productName || code,
      secondary: useProductMaster().secondaryId(product),
      imageUrl: product.mainImageUrl,
      countedSoFar,
    };
  } catch (err) {
    logger.error('Product [Component: SessionCountDetail] - Failed to resolve product for confirmation', err);
    return null;
  }
}

async function openCamera() {
  prepareScanSuccessFeedback();
  if (!(await ensureSessionStarted())) return;
  isCameraOpen.value = true;
}

function openRecentScans() {
  isRecentScansOpen.value = true;
}

async function toggleKeyboardEntry() {
  if (!isKeyboardEntryOpen.value) prepareScanSuccessFeedback();
  if (!isKeyboardEntryOpen.value && !(await ensureSessionStarted())) return;
  isKeyboardEntryOpen.value = !isKeyboardEntryOpen.value;
  if (isKeyboardEntryOpen.value) {
    setTimeout(() => { mobileScanInput.value?.$el?.setFocus?.(); }, 0);
  }
}

function goHandCountedFromSheet() {
  isRecentScansOpen.value = false;
  router.push(`/add-hand-counted/${props.workEffortId}/${props.inventoryCountImportId}/${props.inventoryCountTypeId}`);
}

// Transition a SESSION_CREATED session to SESSION_ASSIGNED so counting can begin. Returns false on failure.
async function ensureSessionStarted() {
  if (inventoryCountImport.value?.statusId === 'SESSION_CREATED') {
    try {
      await trackSessionStatusChange(props.inventoryCountImportId, () => useInventoryCountImport().updateSession({
        inventoryCountImportId: props.inventoryCountImportId,
        statusId: 'SESSION_ASSIGNED'
      }));
      inventoryCountImport.value.statusId = 'SESSION_ASSIGNED';
    } catch (err) {
      const serverError = commonUtil.getErrorMessage(err);
      logger.error(err);
      commonUtil.showToast(`${translate('Failed to start session')}. ${serverError}`);
      return false;
    }
  }
  return true;
}

async function handleStartOrFocus() {
  prepareScanSuccessFeedback();
  if (!(await ensureSessionStarted())) return;
  setTimeout(() => {
    focusScanner();
  }, 0);
}

function handleScannerFocus() {
  prepareScanSuccessFeedback();
  isScannerFocused.value = true;
}

function handleScannerBlur() {
  isScannerFocused.value = false;
}

async function handleSessionLock(id = viewId) {
  try {
    const userId = useUserProfile().getUserProfile?.username;
    const inventoryCountImportId = props.inventoryCountImportId;
    const currentDeviceId = useUserProfile().getDeviceId;

    // Fetch existing lock
    const existingLockResp = await useInventoryCountImport().getSessionLock({
      inventoryCountImportId,
      deviceId: currentDeviceId,
      userId,
    });
    if (!isCurrentView(id)) return;
    const existingLock = existingLockResp?.data?.entityValueList?.[0] || null;
    currentLock.value = existingLock;

    // --- If existing lock found ---
    if (existingLock) {
      if (existingLock.userId !== userId || existingLock.deviceId !== currentDeviceId) {
        // Different user → lock session
        sessionLocked.value = true;
        commonUtil.showToast('This session is locked by another user.');
        return;
      }

      // Same user + same device → continue, schedule worker
      sessionLocked.value = false;
      commonUtil.showToast('Existing lock found. Resuming session.');

      // Schedule heartbeat worker for existing lock
      let worker: Worker | null = null;
      if (!lockWorker) {
        const workerConfig = WorkerFactory.createWorker<LockHeartbeatWorker>(new URL(LockHeartbeatWorkerUrl, import.meta.url))
        worker = workerConfig.worker
        lockWorker = workerConfig.api;
      }

      const payload = {
        inventoryCountImportId,
        lock: JSON.parse(JSON.stringify(toRaw(currentLock.value))),
        leaseSeconds: lockLeaseSeconds,
        gracePeriod: lockGracePeriod,
        maargUrl: commonUtil.getMaargURL(),
        token: commonUtil.getToken() || '',
        userId,
        deviceId: currentDeviceId
      };

      await lockWorker.startHeartbeat(payload);

      // Message listener
      if (worker) {
        worker.onmessage = async (event: any) => {
          // A heartbeat message from an earlier visit must not navigate this page.
          if (!isCurrentView(id)) return;
          const { type, thruDate } = event.data;
          if (type === 'heartbeatSuccess') {
            // A beat already in flight can answer after the lock was released (submit, discard).
            if (currentLock.value) currentLock.value.thruDate = thruDate;
          } else if (type === 'lockForceReleased') {
            commonUtil.showToast('Session lock was force-released by another user.');
            await releaseSessionLock();
            if (lockWorker) await lockWorker.stopHeartbeat();
            router.push('/tabs/count');
          } else if (type === 'lockExpired') {
            commonUtil.showToast('Session lock expired. Please reacquire the lock.');
            await releaseSessionLock();
            router.push('/tabs/count');
          } else if (type === 'reacquireLock') {
            commonUtil.showToast('Reacquiring lock...');
            await handleSessionLock(id);
          }
        };
      }

      return;
    }

    // --- If no lock found, acquire a new one ---
    const fromDate = Date.now();
    const newLockResp = await useInventoryCountImport().lockSession({
      inventoryCountImportId,
      userId,
      deviceId: currentDeviceId,
      fromDate,
      thruDate: fromDate + (lockLeaseSeconds * 1000)
    });
    if (!isCurrentView(id)) return;

    if (newLockResp?.status === 200) {
      currentLock.value = newLockResp.data;
      commonUtil.showToast('Session lock acquired.');

      let worker: Worker | null = null;
      if (!lockWorker) {
        const workerConfig = WorkerFactory.createWorker<LockHeartbeatWorker>(new URL(LockHeartbeatWorkerUrl, import.meta.url))
        worker = workerConfig.worker
        lockWorker = workerConfig.api;
      }

      const payload = {
        inventoryCountImportId,
        lock: JSON.parse(JSON.stringify(toRaw(currentLock.value))),
        leaseSeconds: lockLeaseSeconds,
        gracePeriod: lockGracePeriod,
        maargUrl: commonUtil.getMaargURL(),
        token: commonUtil.getToken() || '',
        userId,
        deviceId: currentDeviceId
      };

      await lockWorker.startHeartbeat(payload);

      // Listen for messages
      if (worker) {
        worker.onmessage = async (event: any) => {
          // A heartbeat message from an earlier visit must not navigate this page.
          if (!isCurrentView(id)) return;
          const { type, thruDate } = event.data;
          if (type === 'heartbeatSuccess') {
            // A beat already in flight can answer after the lock was released (submit, discard).
            if (currentLock.value) currentLock.value.thruDate = thruDate;
          } else if (type === 'lockForceReleased') {
            commonUtil.showToast('Session lock was force-released by another user.');
            await releaseSessionLock();
            if (lockWorker) await lockWorker.stopHeartbeat();
            router.push('/tabs/count');
          } else if (type === 'lockExpired') {
            commonUtil.showToast('Session lock expired. Please reacquire the lock.');
            await releaseSessionLock();
            router.push('/tabs/count');
          } else if (type === 'reacquireLock') {
            commonUtil.showToast('Reacquiring lock...');
            await handleSessionLock(id);
          }
        };
      }
      isNewLockAcquired.value = true;
    } else {
      throw newLockResp;
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error('Error handling session lock', err);
    if (!isCurrentView(id)) return;
    sessionLocked.value = true;
    commonUtil.showToast(`${translate('Error while acquiring session lock.')} ${serverError}`);
  }
}

/** Releases the active lock */
async function releaseSessionLock() {
  if (!currentLock.value) return;

  try {
    const payload = {
      inventoryCountImportId: props.inventoryCountImportId,
      userId: useUserProfile().getUserProfile?.username,
      thruDate: Date.now(),
      fromDate: currentLock.value.fromDate
    };

    const resp = await useInventoryCountImport().releaseSession(payload);
    if (resp?.status === 200) {
      commonUtil.showToast('Session lock released.');
      currentLock.value = null;
    } else {
      throw resp;
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error('Error releasing session lock', err);
    commonUtil.showToast(`${translate('Error while releasing session lock.')} ${serverError}`);
  }
}

async function getTotalItemCount() {
  try {
    const resp = await useInventoryCountImport().getInventoryCountImportItemCount(props.inventoryCountImportId)
    if (resp?.status === 200 && resp.data?.count !== undefined) {
      totalItems.value = resp.data.count
    } else {
      totalItems.value = 0
    }
  } catch (err) {
    logger.error('Failed to fetch total item count', err);
    totalItems.value = 0;
  }
}

function timeAgo (time: number) {
  return DateTime.fromMillis(time).toRelative();
}

function openMatchModal(item: any) {
  matchedItem.value = item;
  queryString.value = item.productIdentifier;
  isMatchModalOpen.value = true;
  handleSearch();
}

function closeMatchModal() {
  selectedProductId.value = '';
  isMatchModalOpen.value = false;
  products.value = [];
  queryString.value = "";
}

function focusMatchSearch() {
  matchSearchbar.value?.$el?.setFocus();
}

async function handleSearch() {
  selectedProductId.value = '';
  if (!queryString.value.trim()) {
    isSearching.value = false;
    return;
  }
  await getProducts();
  isSearching.value = true;
}

function handleLiveSearch() {
  selectedProductId.value = ''
    if (!queryString.value?.trim() || queryString.value.trim().length < 4) {
    products.value = []
    isSearching.value = false
    return
  }
  isLoading.value = true
  debouncedMatchSearch()
}

async function getProducts() {

  const queryPayload = useProductMaster().buildProductQuery({
    keyword: queryString.value.trim(),
    viewSize: 100,
    filter: 'isVirtual:false,productTypeId:FINISHED_GOOD,-prodCatalogCategoryTypeIds:PCCT_DISCONTINUED',
  })

  isLoading.value = true
  try {
    const resp = await useProductMaster().loadProducts(queryPayload)
    if (resp?.status === 200 && resp.data?.response?.docs) {
      products.value = resp.data.response.docs.length ? resp.data.response.docs : []
    }
  } catch (err) {
    logger.error('Failed to fetch products', err);
  } finally {
    isLoading.value = false
  }
}

async function saveMatchProduct() {
  if (!aggregationWorker || !aggregationWorkerApi) {
    commonUtil.showToast("Aggregation worker not initialized.")
    return
  }
  if (!selectedProductId.value) {
    commonUtil.showToast("Please select a product to match");
    return;
  }

  const existingUndirected = await useInventoryCountImport().getInventoryCountImportByProductId(props.inventoryCountImportId, selectedProductId.value);

  const context = {
    maargUrl: commonUtil.getMaargURL(),
    omsInstance: commonUtil.getOMSInstanceName(),
    token: commonUtil.getToken(),
    omsUrl: commonUtil.getOmsURL(),
    userLoginId: useUserProfile().getUserProfile?.username,
    facilityId: useProductStore().getCurrentFacility?.facilityId,
    isRequested: existingUndirected ? existingUndirected.isRequested : props.inventoryCountTypeId === 'DIRECTED_COUNT' ? 'N' : 'Y',
  };

  const plainItem = JSON.parse(JSON.stringify(toRaw(matchedItem.value)));
  const plainContext = JSON.parse(JSON.stringify(context));

  try {
    const result = await aggregationWorkerApi.matchProductLocallyAndSync(
      props.inventoryCountImportId,
      plainItem,
      selectedProductId.value,
      plainContext
    );
    if (result.success) {
      commonUtil.showToast("Product matched successfully");
      closeMatchModal();
    } else {
      const serverError = commonUtil.getErrorMessage(result.error);
      logger.error(result.error);
      commonUtil.showToast(`${translate("Failed to match product")}. ${serverError}`);
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate("An error occurred while matching product")}. ${serverError}`);
  }
}

function getAggregationContext() {
  return {
    omsUrl: commonUtil.getOmsURL(),
    omsInstance: commonUtil.getOMSInstanceName(),
    userLoginId: useUserProfile().getUserProfile?.username,
    maargUrl: commonUtil.getMaargURL(),
    token: commonUtil.getToken(),
    barcodeIdentification: useProductStore().getBarcodeIdentificationPref,
    inventoryCountTypeId: props.inventoryCountTypeId,
    facilityId: useProductStore().getCurrentFacility?.facilityId
  };
}

/** Resolves once the worker has aggregated and synced everything it can for this session. */
async function finalizeAggregationAndSync() {
  if (!aggregationWorkerApi) throw new Error('Count sync is not ready');
  // A worker that never loaded never answers; with a limit, submit reports that counts are still on the device.
  return withTimeout(aggregationWorkerApi.flushSession(props.inventoryCountImportId, sessionContext || getAggregationContext()),
    60000, 'Count sync did not answer');
}

async function confirmSubmit() {
  showSubmitAlert.value = false
  if (!isSessionReady.value || isSubmitting.value) return
  if (unmatchedItems.value.length > 0) {
    commonUtil.showToast(translate("Unmatched products should be resolved before submission"))
    return
  }
  isSubmitting.value = true
  isCameraOpen.value = false
  const id = viewId
  try {
    await loader.present('Syncing count...')
    // Submit only after every scan and changed count has reached the server.
    const result = await finalizeAggregationAndSync()
    // The user left while syncing: do not submit on their behalf.
    if (!isCurrentView(id)) return
    if (result.unmatchedRecords > 0) {
      commonUtil.showToast(translate("Unmatched products should be resolved before submission"))
      return
    }
    if (result.pendingScans > 0 || result.pendingRecords > 0) {
      commonUtil.showToast(translate("Some counts have not synced. Check your connection and try again."))
      return
    }
    await trackSessionStatusChange(props.inventoryCountImportId, () => useInventoryCountImport().updateSession({
      inventoryCountImportId: props.inventoryCountImportId,
      statusId: 'SESSION_SUBMITTED'
    }))
    // Once the user has left, the lock and heartbeat may belong to a later visit.
    if (!isCurrentView(id)) return
    inventoryCountImport.value.statusId = 'SESSION_SUBMITTED'
    // Stop the heartbeat first: a beat sent after the release would extend the lock it just ended.
    if (lockWorker) await lockWorker.stopHeartbeat()
    await releaseSessionLock()
    if (!isCurrentView(id)) return
    commonUtil.showToast('Session submitted successfully')
    router.replace(`/count-progress-review/${props.workEffortId}`)
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    if (isCurrentView(id)) commonUtil.showToast(`${translate("Could not sync and submit this session. Your counts are saved on this device. Please try again.")} ${serverError}`);
  } finally {
    loader.dismiss()
    isSubmitting.value = false
  }
}

async function confirmDiscard() {
  if (!isSessionReady.value) return
  showDiscardAlert.value = false
  const id = viewId
  try {
    // Best effort, as before: a failed sync must not prevent discarding.
    await finalizeAggregationAndSync().catch((err) => console.warn('[Session] Sync before discard failed', err))
    if (!isCurrentView(id)) return
    await trackSessionStatusChange(props.inventoryCountImportId, () => useInventoryCountImport().updateSession({
      inventoryCountImportId: props.inventoryCountImportId,
      statusId: 'SESSION_VOIDED',
      fromDate: currentLock.value?.fromDate
    }))
    if (!isCurrentView(id)) return
    inventoryCountImport.value.statusId = 'SESSION_VOIDED'
    if (lockWorker) await lockWorker.stopHeartbeat()
    await releaseSessionLock()
    if (!isCurrentView(id)) return
    commonUtil.showToast('Session discarded')
    await router.push('/tabs/count')
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    if (isCurrentView(id)) commonUtil.showToast(`${translate('Failed to discard session')}. ${serverError}`);
  }
}

async function reopen() {
  if (!isSessionReady.value) return
  const id = viewId
  try {
    await trackSessionStatusChange(props.inventoryCountImportId, () => useInventoryCountImport().updateSession({ inventoryCountImportId: props.inventoryCountImportId, statusId: 'SESSION_ASSIGNED' }));
    // Starting a heartbeat after the user left would hold the lock with no page to release it.
    if (!isCurrentView(id)) return
    commonUtil.showToast('Session reopened');
    await handleSessionLock(id);
    if (!isCurrentView(id)) return
    inventoryCountImport.value.statusId = 'SESSION_ASSIGNED';
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    if (isCurrentView(id)) commonUtil.showToast(`${translate('Failed to reopen session')}. ${serverError}`);
  }
}

const handleIndexedDBSearch = debounce(async () => {
  if (!searchKeyword.value.trim()) {
    filteredItems.value = [] // show all
    return
  }
  const results = await useInventoryCountImport().searchInventoryItemsByIdentifier(
    props.inventoryCountImportId,
    searchKeyword.value,
    selectedSegment.value
  )
  filteredItems.value = results
}, 150)

function clearSearchResults() {
  searchKeyword.value = ''
  filteredItems.value = []
}

function getScanContext(item: any) {
  if (!item || !item.productIdentifier || !events.value?.length) return {}

  //newest to oldest
  const sortedScans = [...events.value].sort(
    (predecessor, successor) => (successor.createdAt ?? 0) - (predecessor.createdAt ?? 0)
  )

  const unmatchedIndex = sortedScans.findIndex(
    (scan) => scan.scannedValue === item.productIdentifier
  )
  if (unmatchedIndex === -1) return {}

  //How many scans ago = index itself since list is newest→oldest
  const scansAgo = unmatchedIndex + 1

  // Find previous good scan (relative newer scan)
  let previousGood = null
  let previousGoodIndex = -1

  for (let i = unmatchedIndex - 1; i >= 0; i--) {
    if (sortedScans[i]?.productId) {
      previousGood = sortedScans[i]
      previousGoodIndex = i
      break
    }
  }

  // Find next good scan (relative older scan)
  let nextGood = null
  let nextGoodIndex = -1

  for (let i = unmatchedIndex + 1; i < sortedScans.length; i++) {
    if (sortedScans[i]?.productId) {
      nextGood = sortedScans[i]
      nextGoodIndex = i
      break
    }
  }

  //Compute scan-distance relative to the unmatched item
  const previousDistance =
    previousGoodIndex !== -1 ? previousGoodIndex - unmatchedIndex : -1

  const nextDistance =
    nextGoodIndex !== -1 ? unmatchedIndex - nextGoodIndex : -1

  return {
    // how many scans ago this mismatched item occurred
    scansAgo,
    previousGood,
    previousGoodIndex,
    previousDistance: Math.abs(previousDistance),
    nextGood,
    nextGoodIndex,
    nextDistance: Math.abs(nextDistance)
  }
}

function showTime(date: number) {
  commonUtil.showToast(`Scanned at: ${DateTime.fromMillis(Number(date)).toFormat("dd LLL yyyy tt")}`);
}

const isImageModalOpen = ref(false)
const largeImage = ref("")

function openImagePreview(src: string) {
  if (!src) return
  largeImage.value = src
  isImageModalOpen.value = true
}

function closeImagePreview() {
  isImageModalOpen.value = false
}

// Negate ScanEvent record
function openScanActionMenu(item: any) {
  selectedScan.value = item
  popoverTrigger.value = `scan-event-action-${item.id}`
  showScanAction.value = true
}

// Remove confirmation
const showRemoveConfirmAlert = ref(false)
const removeTargetScan = ref<any>(null)
const removeConfirmMessage = ref('')

function confirmRemoveScan(item: any) {
  removeTargetScan.value = item
  showScanAction.value = false

  const sku = item.scannedValue
  const qty = item.quantity

  removeConfirmMessage.value = `
    ${translate('SKU')}: ${sku}<br/>
    ${translate('Quantity')}: <b>${qty}</b><br/><br/>
    ${translate('What would you like to remove?')}
  `

  showRemoveConfirmAlert.value = true
}

const removeConfirmButtons = [
  {
    text: translate('Cancel'),
    role: 'cancel'
  },
  {
    text: translate('Only this scan'),
    handler: async () => {
      await negateSingleScan(removeTargetScan.value)
    }
  },
  {
    text: translate('All scans of this SKU'),
    handler: async () => {
      await negateAllScansOfSku(removeTargetScan.value)
    }
  }
]

async function negateSingleScan(item: any) {
  try {
    await useInventoryCountImport().recordScan({
      inventoryCountImportId: props.inventoryCountImportId,
      productIdentifier: item.scannedValue,
      productId: item.productId,
      negatedScanEventId: item.id,
      quantity: -Math.abs(item.quantity || 1),
      source: 'remove_scan'
    })

    commonUtil.showToast(translate('Scan removed'))
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate('Failed to remove scan')}. ${serverError}`);
  } finally {
    resetRemoveConfirm()
  }
}

async function negateAllScansOfSku(item: any) {
  try {
    const sku = item.scannedValue

    const scansToNegate = events.value.filter(
      (e: any) =>
        e.scannedValue === sku &&
        e.quantity > 0 &&
        e.aggApplied === 1 &&
        !negatedScanEventIds.value.has(e.id)
    )

    for (const scan of scansToNegate) {
      await useInventoryCountImport().recordScan({
        inventoryCountImportId: props.inventoryCountImportId,
        productIdentifier: scan.scannedValue,
        productId: scan.productId,
        negatedScanEventId: scan.id,
        quantity: -Math.abs(scan.quantity || 1),
        source: 'remove_all_scans'
      })
    }
    commonUtil.showToast(translate('Removed all scans for') + ` ${sku}`)
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate('Failed to remove scans')}. ${serverError}`);
  } finally {
    resetRemoveConfirm()
  }
}

function resetRemoveConfirm() {
  showRemoveConfirmAlert.value = false
  removeTargetScan.value = null
  removeConfirmMessage.value = ''
}

</script>

<style scoped>

main {
  display: grid;
  grid-template-columns: 25% auto;
  justify-content: unset;
  align-items: stretch;
  height: 100%;
}

.count-events {
  border-right: 1px solid var(--ion-color-medium);
  contain: paint;
  height: 100%;
  display: grid;
  grid-template-areas:
  "scan"
  "focus"
  "empty"
  "events";

  grid-template-rows: min-content min-content min-content 1fr;
}

.scan {
  grid-area: scan;
}

.focus {
  grid-area: focus;
}

.empty {
  grid-area: empty;
}

.events {
  grid-area: events;
  overflow-y: scroll;
  max-height: 100%;
  position: relative;
}

.events ion-list {
  position: absolute;
  inset-inline: 0;
}

.add-hand-counted {
  position: absolute;
  bottom: var(--spacer-base);
  inset-inline: var(--spacer-sm);
  width: stretch;
  grid-area: events;
  align-self: end;
}

ion-card ion-item {
  --background: transparent
}

.count-dashboard {
  height: 100%;
  overflow-y: scroll;
}

.header {
  display: flex;
  flex-wrap: wrap;
}

.header ion-item {
  flex: 1 0 max-content;
}

.header ion-button {
  flex: 0 1 max-content;
}

.statistics {
  display: flex;
  flex-wrap: wrap;
  align-items: start;
}

.statistics ion-card {
  flex: 0 1 305px;
}

.mobile-statistics-card {
  display: none;
}

ion-segment {
  justify-content: start;
  border-bottom: 1px solid var(--ion-color-medium);
}

ion-segment-view {
  height: unset;
  min-height: 100%;
}

/* Ionic wraps the search and list into separate rows on narrow screens. Keep those rows packed at the top. */
ion-segment-content.cards {
  align-content: flex-start;
}

.segment-mobile-icon,
.segment-mobile-count {
  display: none;
}

.search {
  display: flex;
  align-items: center;
  width: 100%;
}

.search>* {
  flex: 1 1 375px;
}

.big-number {
  font-size: 78px;
  line-height: 1.2;
  margin: 0;
  color: rgba(var(--ion-text-color));
}

.virtual-list {
  display: block;
  width: 100%;
  height: auto;
  max-height: calc(100vh - 200px); /* Adjust for toolbar and stats height */
  overflow-y: auto;
}

.virtual-list ion-item,
.flat-list-item,
.unmatched-group {
  --min-height: 64px;
  height: auto;
  width: 100%;
  border-bottom: 1px solid var(--ion-color-light);
}

.virtual-list ion-item::part(native),
.flat-list-item::part(native),
.unmatched-group ion-item::part(native) {
  align-items: flex-start;
  padding-top: 8px;
  height: auto;
}

.loading-overlay {
  position: fixed;
  inset: 0; /* covers entire screen */
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: all; /* ensure it blocks all clicks */
}

.clickable-time {
  text-decoration: underline;
  cursor: pointer;
}

.clickable-image {
  cursor: pointer;
  border-radius: 6px;
}
.image-preview-modal ion-img {
  width: 100%;
  height: auto;
  object-fit: contain;
}

.img-preview {
  cursor: pointer;
  position: relative;
}

.qty-badge {
  border-radius: 100%;
  top: -5px;
  right: -1px;
  position: absolute;
  font-size: 10px;
}

.info-card,
.empty-state {
  width: 100%;
  flex: 1 1 100%;
}

/* Mobile: single column, hide the desktop rail, stack the stat cards, show the action bar */
@media (max-width: 991px) {
  main {
    grid-template-columns: 1fr;
  }

  .count-events {
    display: none;
  }

  .statistics {
    flex-direction: column;
    flex-wrap: nowrap;
  }

  .statistics ion-card {
    align-self: stretch;
    flex: 0 0 auto;
  }

  .desktop-statistics-card {
    display: none;
  }

  .mobile-statistics-card {
    display: block;
  }

  .search {
    flex-wrap: wrap;
  }

  .segment-desktop-label {
    position: absolute;
    opacity: 0;
  }

  .segment-mobile-icon,
  .segment-mobile-count {
    display: block;
  }
}

@media (min-width: 992px) {
  .mobile-action-bar {
    display: none;
  }
}

.mobile-actions {
  display: flex;
  align-items: center;
  gap: var(--spacer-xs);
  padding: var(--spacer-2xs) var(--spacer-xs);
}

.mobile-actions .scan-action {
  flex: 1;
}

.icon-action {
  position: relative;
}

.action-badge {
  position: absolute;
  top: 0;
  inset-inline-end: 0;
}

</style>
