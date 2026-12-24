package com.diamondlounge.diamondsite

import android.app.Activity
import android.app.role.RoleManager
import android.content.Intent
import android.os.Build
import android.provider.Settings

/** Source prototype for an eventual Android browser Activity; no role is changed automatically. */
object DefaultBrowserRole {
    data class State(val available: Boolean, val held: Boolean)
    fun state(activity: Activity): State {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return State(false, false)
        val manager = activity.getSystemService(RoleManager::class.java) ?: return State(false, false)
        val available = manager.isRoleAvailable(RoleManager.ROLE_BROWSER)
        return State(available, available && manager.isRoleHeld(RoleManager.ROLE_BROWSER))
    }
    /** Call only from an explicit "Set as default browser" action. Android owns consent. */
    fun consentIntent(activity: Activity): Intent? {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val manager = activity.getSystemService(RoleManager::class.java)
            if (manager != null && manager.isRoleAvailable(RoleManager.ROLE_BROWSER)) {
                if (manager.isRoleHeld(RoleManager.ROLE_BROWSER)) return null
                return manager.createRequestRoleIntent(RoleManager.ROLE_BROWSER)
            }
        }
        val settings = Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS)
        return if (settings.resolveActivity(activity.packageManager) != null) settings else null
    }
}
